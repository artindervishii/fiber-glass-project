package com.fiberglassaa.sitereports;

import com.fiberglassaa.attendance.AttendanceRecords;
import com.fiberglassaa.attendance.AttendanceRecords.JobSiteCrewMember;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AssignmentDirectory;
import com.fiberglassaa.organization.ProjectDirectory;
import com.fiberglassaa.sitereports.api.SiteReportCrewMember;
import com.fiberglassaa.sitereports.api.SiteReportPhotoResponse;
import com.fiberglassaa.sitereports.api.SiteReportQuantity;
import com.fiberglassaa.sitereports.api.SiteReportResponse;
import com.fiberglassaa.sitereports.api.SiteReportSummaryResponse;
import com.fiberglassaa.sitereports.api.SiteReportWeather;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/** Builds report responses: names from identity and organization, the crew from attendance. */
@Component
class SiteReportViews {

    private final SiteReportPhotoRepository photos;
    private final AssignmentDirectory assignments;
    private final ProjectDirectory projects;
    private final EmployeeDirectory employees;
    private final AttendanceRecords attendance;
    private final Clock clock;

    SiteReportViews(SiteReportPhotoRepository photos, AssignmentDirectory assignments, ProjectDirectory projects,
                    EmployeeDirectory employees, AttendanceRecords attendance, Clock clock) {
        this.photos = photos;
        this.assignments = assignments;
        this.projects = projects;
        this.employees = employees;
        this.attendance = attendance;
        this.clock = clock;
    }

    SiteReportResponse detail(SiteReport report) {
        List<JobSiteCrewMember> crew = crew(report);
        List<SiteReportPhoto> reportPhotos = photos.findByReportIdOrderByUploadedAt(report.getId());
        Set<UUID> people = new HashSet<>();
        people.add(report.getAuthorEmployeeId());
        if (report.getSubmittedByEmployeeId() != null) {
            people.add(report.getSubmittedByEmployeeId());
        }
        crew.forEach(member -> people.add(member.employeeId()));
        reportPhotos.forEach(photo -> people.add(photo.getUploadedByEmployeeId()));
        Map<UUID, EmployeeRef> refs = employees.refs(people);
        EmployeeRef reopenedBy = report.getReopenedByUserId() == null ? null
                : employees.findByUserId(report.getReopenedByUserId()).map(EmployeeInfo::toRef).orElse(null);
        return new SiteReportResponse(report.getId(), jobSite(report.getJobSiteId()), project(report.getProjectId()),
                report.getReportDate(), report.getStatus(), ref(refs, report.getAuthorEmployeeId()),
                report.getSubmittedByEmployeeId() == null ? null : ref(refs, report.getSubmittedByEmployeeId()),
                report.getSubmittedAt(), weather(report), report.getWorkPerformed(), quantities(report),
                report.getObstructions(), report.getIncidents(), report.getNotes(),
                crew.stream().map(member -> new SiteReportCrewMember(ref(refs, member.employeeId()),
                        member.firstStartAt(), member.lastEndAt(), member.workedMinutes(), member.working())).toList(),
                crewMinutes(crew),
                reportPhotos.stream().map(photo -> photo(photo, ref(refs, photo.getUploadedByEmployeeId()))).toList(),
                report.getReopenedAt(), reopenedBy, report.getUpdatedAt(), report.getVersion());
    }

    List<SiteReportSummaryResponse> summaries(List<SiteReport> reports) {
        if (reports.isEmpty()) {
            return List.of();
        }
        Set<UUID> ids = reports.stream().map(SiteReport::getId).collect(Collectors.toSet());
        Map<UUID, Integer> photoCounts = new HashMap<>();
        for (Object[] row : photos.countByReports(ids)) {
            photoCounts.put((UUID) row[0], ((Number) row[1]).intValue());
        }
        Map<UUID, JobSiteRef> sites = assignments.jobSiteRefs(reports.stream().map(SiteReport::getJobSiteId)
                .collect(Collectors.toSet()));
        Map<UUID, ProjectDirectory.ProjectLabel> labels = projects.labels(reports.stream()
                .map(SiteReport::getProjectId).collect(Collectors.toSet()));
        Map<UUID, EmployeeRef> authors = employees.refs(reports.stream().map(SiteReport::getAuthorEmployeeId)
                .collect(Collectors.toSet()));
        return reports.stream().map(report -> {
            List<JobSiteCrewMember> crew = crew(report);
            ProjectDirectory.ProjectLabel label = labels.get(report.getProjectId());
            return new SiteReportSummaryResponse(report.getId(), site(sites, report.getJobSiteId()),
                    label == null ? null : new IdName(label.id(), label.name()), report.getReportDate(),
                    report.getStatus(), ref(authors, report.getAuthorEmployeeId()), report.getSubmittedAt(),
                    crew.size(), crewMinutes(crew), photoCounts.getOrDefault(report.getId(), 0),
                    report.getObstructions() != null, report.getIncidents() != null, weather(report));
        }).toList();
    }

    SiteReportPhotoResponse photo(SiteReportPhoto photo) {
        return photo(photo, employees.ref(photo.getUploadedByEmployeeId()));
    }

    JobSiteRef jobSite(UUID jobSiteId) {
        return assignments.jobSiteRef(jobSiteId)
                .orElseThrow(() -> new IllegalStateException("A report's job site is missing"));
    }

    @Nullable IdName project(UUID projectId) {
        return projects.find(projectId).map(label -> new IdName(label.id(), label.name())).orElse(null);
    }

    Map<UUID, JobSiteRef> jobSites(Collection<UUID> jobSiteIds) {
        return assignments.jobSiteRefs(jobSiteIds);
    }

    private List<JobSiteCrewMember> crew(SiteReport report) {
        return attendance.crewAt(report.getJobSiteId(), report.getReportDate(), Instant.now(clock));
    }

    private static int crewMinutes(List<JobSiteCrewMember> crew) {
        return crew.stream().mapToInt(JobSiteCrewMember::workedMinutes).sum();
    }

    private static SiteReportPhotoResponse photo(SiteReportPhoto photo, EmployeeRef uploadedBy) {
        return new SiteReportPhotoResponse(photo.getId(), photo.getCaption(), photo.getContentType(),
                photo.getSizeBytes(), photo.getUploadedAt(), uploadedBy);
    }

    static @Nullable SiteReportWeather weather(SiteReport report) {
        return report.getWeatherCondition() == null ? null
                : new SiteReportWeather(report.getWeatherCondition(), report.getTemperatureC());
    }

    static List<SiteReportQuantity> quantities(SiteReport report) {
        return report.getQuantities().stream()
                .map(row -> new SiteReportQuantity(row.activity(), row.quantity(), row.unit()))
                .toList();
    }

    private EmployeeRef ref(Map<UUID, EmployeeRef> refs, UUID employeeId) {
        EmployeeRef ref = refs.get(employeeId);
        return ref != null ? ref : employees.ref(employeeId);
    }

    private JobSiteRef site(Map<UUID, JobSiteRef> sites, UUID jobSiteId) {
        JobSiteRef ref = sites.get(jobSiteId);
        return ref != null ? ref : jobSite(jobSiteId);
    }
}
