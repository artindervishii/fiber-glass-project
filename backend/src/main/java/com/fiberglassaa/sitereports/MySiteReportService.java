package com.fiberglassaa.sitereports;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.SiteReportSubmitted;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.documents.StoredFiles.StoredUpload;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.AssignedJobSite;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.JobSiteLocation;
import com.fiberglassaa.sitereports.api.ActivitySuggestionsResponse;
import com.fiberglassaa.sitereports.api.SiteReportCreateRequest;
import com.fiberglassaa.sitereports.api.SiteReportPhotoResponse;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportSummaryResponse;
import com.fiberglassaa.sitereports.api.SiteReportUpdateRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * Daily site reports in the app, for holders of {@code sitereports.write}. A writer reaches the reports of job sites
 * assigned to them today or on the report's day, and the reports they wrote; for anyone else a report doesn't exist
 * (NOT_FOUND).
 */
@Service
public class MySiteReportService {

    /** How many days back a report may be started. */
    static final int MAX_DAYS_BACK = 7;
    /** At most this many photos per report. */
    static final int MAX_PHOTOS = 12;
    private static final int MAX_CAPTION = 200;

    private final SiteReportRepository reports;
    private final SiteReportPhotoRepository photos;
    private final SiteReportViews views;
    private final SitePhotos photoFiles;
    private final AssignmentDirectory assignments;
    private final EmployeeDirectory employees;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transactions;
    private final TransactionTemplate readTransactions;
    private final Clock clock;

    MySiteReportService(SiteReportRepository reports, SiteReportPhotoRepository photos, SiteReportViews views,
                        SitePhotos photoFiles, AssignmentDirectory assignments, EmployeeDirectory employees,
                        AccessScope accessScope, AuditService audit, ApplicationEventPublisher events,
                        PlatformTransactionManager transactionManager, Clock clock) {
        this.reports = reports;
        this.photos = photos;
        this.views = views;
        this.photoFiles = photoFiles;
        this.assignments = assignments;
        this.employees = employees;
        this.accessScope = accessScope;
        this.audit = audit;
        this.events = events;
        this.transactions = new TransactionTemplate(transactionManager);
        this.readTransactions = new TransactionTemplate(transactionManager);
        this.readTransactions.setReadOnly(true);
        this.clock = clock;
    }

    /** The result of a create: the new report, or the one that already exists for that job site and day. */
    public record Created(SiteReportResponse report, boolean created) {
    }

    /** Reports of the job sites assigned to the caller today, and the ones they wrote; newest day first. */
    @Transactional(readOnly = true)
    public PageResponse<SiteReportSummaryResponse> list(@Nullable UUID jobSiteId, @Nullable LocalDate from,
                                                        @Nullable LocalDate to, Pageable pageable) {
        UUID me = writer();
        List<UUID> sites = new ArrayList<>(assignments.assignedJobSites(me, today(me)).stream()
                .map(AssignedJobSite::id).toList());
        if (sites.isEmpty()) {
            sites.add(SiteReportService.NONE);
        }
        Pageable page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Order.desc("reportDate"), Sort.Order.desc("createdAt")));
        Page<SiteReport> found = reports.search(false, sites, me, null, jobSiteId, from, to, null, null, null, null,
                List.of(SiteReportService.NONE), page);
        return new PageResponse<>(views.summaries(found.getContent()), found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }

    /**
     * Starts the report of a job site and day (today or up to {@value #MAX_DAYS_BACK} days back in the caller's time
     * zone). When it exists already, that report is returned instead, whatever its status, also when two people
     * start it at the same moment.
     */
    public Created create(SiteReportCreateRequest request) {
        UUID me = writer();
        LocalDate today = today(me);
        LocalDate date = request.date();
        if (date.isAfter(today) || date.isBefore(today.minusDays(MAX_DAYS_BACK))) {
            throw ApiException.invalidField("date", FieldErrorCode.INVALID);
        }
        JobSiteLocation site = assignments.jobSiteLocations(Set.of(request.jobSiteId())).get(request.jobSiteId());
        if (site == null) {
            throw ApiException.invalidField("jobSiteId", FieldErrorCode.INVALID);
        }
        if (!assignedOn(me, request.jobSiteId(), date, today)) {
            throw ApiException.forbidden();
        }
        Optional<Created> existing = existing(request.jobSiteId(), date);
        if (existing.isPresent()) {
            return existing.get();
        }
        try {
            SiteReportResponse created = Objects.requireNonNull(transactions.execute(status -> {
                SiteReport report = reports.saveAndFlush(new SiteReport(request.jobSiteId(), site.project().id(),
                        date, me, clock.instant()));
                audit.record("SITE_REPORT_CREATED", "SITE_REPORT", report.getId(), null,
                        Map.of("jobSiteId", report.getJobSiteId().toString(), "date", date.toString()));
                return views.detail(report);
            }));
            return new Created(created, true);
        } catch (DataIntegrityViolationException ex) {
            // Someone else started the same job site and day a moment earlier: theirs is the report.
            return existing(request.jobSiteId(), date).orElseThrow(() -> ex);
        }
    }

    @Transactional(readOnly = true)
    public SiteReportResponse get(UUID reportId) {
        return views.detail(reachable(reportId, writer()));
    }

    /** Replaces the written parts of a DRAFT (CONFLICT once submitted or on a stale version). */
    @Transactional
    public SiteReportResponse update(UUID reportId, SiteReportUpdateRequest request) {
        SiteReport report = reachable(reportId, writer());
        requireDraft(report);
        Versions.require(report.getVersion(), request.version());
        report.edit(SiteReportTexts.content(request), clock.instant());
        reports.flush();
        return views.detail(report);
    }

    /**
     * Submits a DRAFT. It needs the work performed and the weather (VALIDATION_FAILED, code REQUIRED, for each that
     * is missing).
     */
    @Transactional
    public SiteReportResponse submit(UUID reportId, Long version) {
        UUID me = writer();
        SiteReport report = reachable(reportId, me);
        requireDraft(report);
        Versions.require(report.getVersion(), version);
        List<ApiFieldError> missing = new ArrayList<>();
        if (report.getWorkPerformed() == null) {
            missing.add(new ApiFieldError("workPerformed", FieldErrorCode.REQUIRED));
        }
        if (report.getWeatherCondition() == null) {
            missing.add(new ApiFieldError("weather.condition", FieldErrorCode.REQUIRED));
        }
        if (!missing.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "The report is not complete.", missing);
        }
        report.submit(me, clock.instant());
        reports.flush();
        audit.record("SITE_REPORT_SUBMITTED", "SITE_REPORT", report.getId(), null,
                Map.of("jobSiteId", report.getJobSiteId().toString(), "date", report.getReportDate().toString()));
        SiteReportResponse submitted = views.detail(report);
        events.publishEvent(new SiteReportSubmitted(report.getId(), report.getJobSiteId(), submitted.jobSite().name(),
                report.getReportDate(), report.getObstructions() != null, report.getIncidents() != null));
        return submitted;
    }

    /** Activities used on the job site's project, most used first. */
    @Transactional(readOnly = true)
    public ActivitySuggestionsResponse activitySuggestions(UUID jobSiteId) {
        UUID me = writer();
        JobSiteLocation site = assignments.jobSiteLocations(Set.of(jobSiteId)).get(jobSiteId);
        if (site == null || !assignments.isAssigned(me, jobSiteId, today(me))) {
            throw ApiException.notFound("Job site not found.");
        }
        return new ActivitySuggestionsResponse(reports.findActivities(site.project().id()));
    }

    /** Adds a photo to a DRAFT; at most {@value #MAX_PHOTOS} (VALIDATION_FAILED, field photos, code TOO_MANY). */
    @Transactional
    public SiteReportPhotoResponse addPhoto(UUID reportId, MultipartFile file, @Nullable String caption) {
        UUID me = writer();
        // Lock first, so the status and the photo count below are current.
        SiteReport report = requireReachable(reports.findForUpdate(reportId).orElseThrow(MySiteReportService::notFound),
                me);
        requireDraft(report);
        String text = SiteReportTexts.clean(caption);
        if (text != null && text.length() > MAX_CAPTION) {
            throw ApiException.invalidField("caption", FieldErrorCode.TOO_LONG);
        }
        if (photos.countByReportId(reportId) >= MAX_PHOTOS) {
            throw ApiException.invalidField("photos", FieldErrorCode.TOO_MANY);
        }
        StoredUpload stored = photoFiles.store(file);
        SiteReportPhoto photo = photos.save(new SiteReportPhoto(reportId, text, stored.contentType(),
                stored.sizeBytes(), stored.sha256(), stored.storageKey(), me, clock.instant()));
        return views.photo(photo);
    }

    /** Removes a photo from a DRAFT. */
    @Transactional
    public void deletePhoto(UUID reportId, UUID photoId) {
        SiteReport report = reachable(reportId, writer());
        requireDraft(report);
        SiteReportPhoto photo = photos.findByIdAndReportId(photoId, reportId)
                .orElseThrow(() -> ApiException.notFound("Photo not found."));
        photos.delete(photo);
        photoFiles.deleteAfterCommit(photo);
    }

    @Transactional(readOnly = true)
    public SiteReportService.PhotoFile photo(UUID reportId, UUID photoId) {
        reachable(reportId, writer());
        SiteReportPhoto photo = photos.findByIdAndReportId(photoId, reportId)
                .orElseThrow(() -> ApiException.notFound("Photo not found."));
        return new SiteReportService.PhotoFile(photo.getContentType(), photo.getSizeBytes(), photoFiles.open(photo));
    }

    private Optional<Created> existing(UUID jobSiteId, LocalDate date) {
        return Optional.ofNullable(readTransactions.execute(status -> reports.findByJobSiteIdAndReportDate(jobSiteId,
                date).map(report -> new Created(views.detail(report), false)).orElse(null)));
    }

    /** A report the writer may open: theirs, or on a job site assigned to them today or on the report's day. */
    private SiteReport reachable(UUID reportId, UUID me) {
        return requireReachable(reports.findById(reportId).orElseThrow(MySiteReportService::notFound), me);
    }

    private SiteReport requireReachable(SiteReport report, UUID me) {
        if (!report.getAuthorEmployeeId().equals(me)
                && !assignedOn(me, report.getJobSiteId(), report.getReportDate(), today(me))) {
            throw notFound();
        }
        return report;
    }

    private boolean assignedOn(UUID me, UUID jobSiteId, LocalDate date, LocalDate today) {
        return assignments.isAssigned(me, jobSiteId, date)
                || (!date.equals(today) && assignments.isAssigned(me, jobSiteId, today));
    }

    private UUID writer() {
        accessScope.require(GlobalPermission.SITEREPORTS_WRITE);
        return accessScope.currentEmployeeId();
    }

    private LocalDate today(UUID employeeId) {
        return employees.get(employeeId).today(clock);
    }

    private static void requireDraft(SiteReport report) {
        if (!report.isDraft()) {
            throw ApiException.conflict("The report is submitted.");
        }
    }

    private static ApiException notFound() {
        return ApiException.notFound("Site report not found.");
    }
}
