package com.fiberglassaa.sitereports;

import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.AttendanceRecords.JobSiteDayCrew;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.SiteReportReopened;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.CompanyLogoService;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.JobSiteLocation;
import com.fiberglassaa.organization.OrganizationSearch;
import com.fiberglassaa.sitereports.api.SiteReportCoverageDay;
import com.fiberglassaa.sitereports.api.SiteReportCoverageResponse;
import com.fiberglassaa.sitereports.api.SiteReportCoverageSite;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportStatus;
import com.fiberglassaa.sitereports.api.SiteReportSummaryResponse;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Daily site reports in the dashboard: reading needs {@code sitereports.read} (all job sites), reopening a submitted
 * report {@code sitereports.manage}.
 */
@Service
public class SiteReportService {

    /** Placeholder for an IN list that must not be empty and must match nothing. */
    static final UUID NONE = new UUID(0, 0);
    /** Longest coverage range, in days (both ends included). */
    static final int MAX_COVERAGE_DAYS = 31;
    private static final int MAX_MATCHING_SITES = 200;
    private static final Map<String, String> SORTS = Map.of("date", "reportDate", "status", "status",
            "submittedAt", "submittedAt");

    /** A photo file to send. */
    public record PhotoFile(String contentType, long sizeBytes, Path file) {
    }

    /** A report as PDF: its file name and the writer of its body. */
    public record PdfFile(String fileName, PdfBody body) {
    }

    /** Writes the PDF. */
    @FunctionalInterface
    public interface PdfBody {
        void writeTo(OutputStream out) throws IOException;
    }

    /** Counts for the dashboard start page, in the company time zone. */
    public record OverviewCounts(int missingYesterday, int submittedToday) {
    }

    /** Photo types the PDF can draw; others (HEIC) are listed by caption only. */
    private static final Set<String> DRAWABLE = Set.of("image/jpeg", "image/png");

    /** List filters; all optional. */
    public record ListQuery(@Nullable UUID projectId, @Nullable UUID jobSiteId, @Nullable LocalDate from,
                            @Nullable LocalDate to, @Nullable SiteReportStatus status,
                            @Nullable Boolean hasObstructions, @Nullable Boolean hasIncidents, @Nullable String q) {
    }

    private final SiteReportRepository reports;
    private final SiteReportPhotoRepository photos;
    private final SiteReportViews views;
    private final SitePhotos photoFiles;
    private final AttendanceRecords attendance;
    private final AssignmentDirectory assignments;
    private final OrganizationSearch search;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final CompanySettingsService settings;
    private final CompanyLogoService logos;
    private final Clock clock;

    SiteReportService(SiteReportRepository reports, SiteReportPhotoRepository photos, SiteReportViews views,
                      SitePhotos photoFiles, AttendanceRecords attendance, AssignmentDirectory assignments,
                      OrganizationSearch search, AccessScope accessScope, AuditService audit,
                      ApplicationEventPublisher events, CompanySettingsService settings, CompanyLogoService logos,
                      Clock clock) {
        this.reports = reports;
        this.photos = photos;
        this.views = views;
        this.photoFiles = photoFiles;
        this.attendance = attendance;
        this.assignments = assignments;
        this.search = search;
        this.accessScope = accessScope;
        this.audit = audit;
        this.events = events;
        this.settings = settings;
        this.logos = logos;
        this.clock = clock;
    }

    /** Reports of all job sites; {@code q} searches the texts and job site names. Sort: date (default, newest). */
    @Transactional(readOnly = true)
    public PageResponse<SiteReportSummaryResponse> list(ListQuery query, Pageable pageable) {
        accessScope.require(GlobalPermission.SITEREPORTS_READ);
        String pattern = Search.containsPattern(query.q());
        List<UUID> matchingSites = new ArrayList<>();
        if (pattern != null && query.q() != null) {
            search.jobSites(query.q().strip(), MAX_MATCHING_SITES, true).items()
                    .forEach(hit -> matchingSites.add(hit.id()));
        }
        if (matchingSites.isEmpty()) {
            matchingSites.add(NONE);
        }
        Page<SiteReport> found = reports.search(true, List.of(NONE), NONE, query.projectId(), query.jobSiteId(),
                query.from(), query.to(), query.status(), query.hasObstructions(), query.hasIncidents(), pattern,
                matchingSites, sorted(pageable));
        return new PageResponse<>(views.summaries(found.getContent()), found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }

    @Transactional(readOnly = true)
    public SiteReportResponse get(UUID reportId) {
        accessScope.require(GlobalPermission.SITEREPORTS_READ);
        return views.detail(find(reportId));
    }

    /**
     * Every day of the range for each job site that had crew or a report in it (at most {@value #MAX_COVERAGE_DAYS}
     * days), ordered by project and job site.
     */
    @Transactional(readOnly = true)
    public SiteReportCoverageResponse coverage(LocalDate from, LocalDate to, @Nullable UUID projectId) {
        accessScope.require(GlobalPermission.SITEREPORTS_READ);
        if (to.isBefore(from) || ChronoUnit.DAYS.between(from, to) >= MAX_COVERAGE_DAYS) {
            throw ApiException.invalidField("to", FieldErrorCode.INVALID);
        }
        Map<UUID, Map<LocalDate, Integer>> crews = new HashMap<>();
        for (JobSiteDayCrew day : attendance.crewCounts(from, to)) {
            crews.computeIfAbsent(day.jobSiteId(), id -> new HashMap<>()).put(day.date(), day.crewCount());
        }
        Map<UUID, Map<LocalDate, SiteReport>> written = new HashMap<>();
        for (SiteReport report : reports.findByReportDateBetween(from, to)) {
            written.computeIfAbsent(report.getJobSiteId(), id -> new HashMap<>())
                    .put(report.getReportDate(), report);
        }
        Set<UUID> siteIds = new HashSet<>(crews.keySet());
        siteIds.addAll(written.keySet());
        Map<UUID, JobSiteLocation> locations = assignments.jobSiteLocations(siteIds);
        Map<UUID, JobSiteRef> refs = views.jobSites(siteIds);
        List<SiteReportCoverageSite> items = new ArrayList<>();
        for (UUID siteId : siteIds) {
            JobSiteLocation location = locations.get(siteId);
            JobSiteRef ref = refs.get(siteId);
            if (location == null || ref == null || (projectId != null && !projectId.equals(location.project().id()))) {
                continue;
            }
            List<SiteReportCoverageDay> days = new ArrayList<>();
            Map<LocalDate, Integer> crewByDay = crews.getOrDefault(siteId, Map.of());
            Map<LocalDate, SiteReport> reportByDay = written.getOrDefault(siteId, Map.of());
            for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
                SiteReport report = reportByDay.get(date);
                days.add(new SiteReportCoverageDay(date, crewByDay.getOrDefault(date, 0),
                        report == null ? null : report.getId(), report == null ? null : report.getStatus()));
            }
            items.add(new SiteReportCoverageSite(ref, location.project(), days));
        }
        items.sort(Comparator.comparing((SiteReportCoverageSite site) -> projectName(site.project()),
                        String.CASE_INSENSITIVE_ORDER)
                .thenComparing(site -> site.jobSite().name(), String.CASE_INSENSITIVE_ORDER));
        return new SiteReportCoverageResponse(from, to, items);
    }

    /**
     * For the dashboard start page, with sitereports.read (empty without): job sites that had crew yesterday but no
     * submitted report for that day (as the coverage view shows them), and reports submitted today. Days are the
     * company's.
     */
    @Transactional(readOnly = true)
    public Optional<OverviewCounts> overviewCounts() {
        if (!accessScope.has(GlobalPermission.SITEREPORTS_READ)) {
            return Optional.empty();
        }
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        LocalDate today = LocalDate.now(clock.withZone(zone));
        LocalDate yesterday = today.minusDays(1);
        Set<UUID> crewed = new HashSet<>();
        for (JobSiteDayCrew day : attendance.crewCounts(yesterday, yesterday)) {
            if (day.crewCount() > 0) {
                crewed.add(day.jobSiteId());
            }
        }
        crewed.retainAll(assignments.jobSiteLocations(crewed).keySet());
        for (SiteReport report : reports.findByReportDateAndStatus(yesterday, SiteReportStatus.SUBMITTED)) {
            crewed.remove(report.getJobSiteId());
        }
        long submitted = reports.countByStatusAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                SiteReportStatus.SUBMITTED, today.atStartOfDay(zone).toInstant(),
                today.plusDays(1).atStartOfDay(zone).toInstant());
        return Optional.of(new OverviewCounts(crewed.size(), Math.toIntExact(submitted)));
    }

    /**
     * Makes a submitted report a DRAFT again so its author can correct it; audited, nobody is notified. Its open
     * dashboard alert closes.
     */
    @Transactional
    public SiteReportResponse reopen(UUID reportId, Long version) {
        accessScope.require(GlobalPermission.SITEREPORTS_MANAGE);
        SiteReport report = find(reportId);
        if (report.isDraft()) {
            throw ApiException.conflict("The report is not submitted.");
        }
        Versions.require(report.getVersion(), version);
        report.reopen(accessScope.currentUserId(), clock.instant());
        reports.flush();
        audit.record("SITE_REPORT_REOPENED", "SITE_REPORT", report.getId(), null,
                Map.of("jobSiteId", report.getJobSiteId().toString(), "date", report.getReportDate().toString()));
        events.publishEvent(new SiteReportReopened(report.getId()));
        return views.detail(report);
    }

    /**
     * One report as an A4 PDF: company name and logo, job site, date, weather, crew with hours, work, quantities,
     * obstructions, incidents, notes and photo thumbnails; times in the company time zone. Drafts too (marked as
     * such). Audited as an export.
     */
    @Transactional(readOnly = true)
    public PdfFile pdf(UUID reportId) {
        accessScope.require(GlobalPermission.SITEREPORTS_READ);
        SiteReport report = find(reportId);
        SiteReportResponse detail = views.detail(report);
        List<SiteReportPdf.Photo> pdfPhotos = photos.findByReportIdOrderByUploadedAt(reportId).stream()
                .map(photo -> new SiteReportPdf.Photo(photo.getCaption(),
                        DRAWABLE.contains(photo.getContentType()) ? photoFiles.open(photo) : null))
                .toList();
        String companyName = settings.profile().companyName();
        ZoneId zone = ZoneId.of(settings.profile().defaultTimeZone());
        byte[] logo = logos.current().map(CompanyLogoService.Logo::content).orElse(null);
        Instant now = clock.instant();
        audit.recordAccess("SITE_REPORT_EXPORTED", "SITE_REPORT", reportId, null, Map.of("format", "PDF",
                "jobSiteId", report.getJobSiteId().toString(), "date", report.getReportDate().toString()));
        String site = detail.jobSite().name().replaceAll("[^A-Za-z0-9]+", "-").replaceAll("(^-+)|(-+$)", "")
                .toLowerCase(Locale.ROOT);
        String fileName = "site-report-" + report.getReportDate() + (site.isEmpty() ? "" : "-" + site) + ".pdf";
        return new PdfFile(fileName, out -> SiteReportPdf.write(detail, companyName, logo, pdfPhotos, zone, now, out));
    }

    @Transactional(readOnly = true)
    public PhotoFile photo(UUID reportId, UUID photoId) {
        accessScope.require(GlobalPermission.SITEREPORTS_READ);
        find(reportId);
        SiteReportPhoto photo = photos.findByIdAndReportId(photoId, reportId)
                .orElseThrow(() -> ApiException.notFound("Photo not found."));
        return new PhotoFile(photo.getContentType(), photo.getSizeBytes(), photoFiles.open(photo));
    }

    private SiteReport find(UUID reportId) {
        return reports.findById(reportId).orElseThrow(() -> ApiException.notFound("Site report not found."));
    }

    /** Maps the API's sort names to entity properties; newest day first by default. */
    private static Pageable sorted(Pageable pageable) {
        if (pageable.getSort().isUnsorted()) {
            return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                    Sort.by(Sort.Order.desc("reportDate"), Sort.Order.desc("createdAt")));
        }
        List<Sort.Order> orders = new ArrayList<>();
        for (Sort.Order order : pageable.getSort()) {
            String property = SORTS.get(order.getProperty());
            if (property == null) {
                throw ApiException.invalidField("sort", FieldErrorCode.NOT_ALLOWED);
            }
            orders.add(order.withProperty(property));
        }
        orders.add(Sort.Order.desc("createdAt"));
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by(orders));
    }

    private static String projectName(@Nullable IdName project) {
        return project == null ? "" : project.name();
    }
}
