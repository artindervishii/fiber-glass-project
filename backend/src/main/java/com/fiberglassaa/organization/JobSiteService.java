package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.api.AssignedJobSiteResponse;
import com.fiberglassaa.organization.api.CreateJobSiteRequest;
import com.fiberglassaa.organization.api.JobSiteResponse;
import com.fiberglassaa.organization.api.UpdateJobSiteRequest;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JobSiteService {

    private static final Set<String> SORTABLE = Set.of("name", "city", "createdAt");

    private final JobSiteRepository jobSites;
    private final ProjectRepository projects;
    private final AssignmentDirectory assignments;
    private final EmployeeDirectory employees;
    private final OrganizationAccess access;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public JobSiteService(JobSiteRepository jobSites, ProjectRepository projects, AssignmentDirectory assignments,
                          EmployeeDirectory employees, OrganizationAccess access, AccessScope accessScope,
                          AuditService audit, Clock clock) {
        this.jobSites = jobSites;
        this.projects = projects;
        this.assignments = assignments;
        this.employees = employees;
        this.access = access;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    /** Sites the signed-in employee may start work at today (in their own time zone). */
    @Transactional(readOnly = true)
    public List<AssignedJobSiteResponse> listMine() {
        UUID employeeId = accessScope.requireSelf(GlobalPermission.ATTENDANCE_RECORD);
        return assignments.assignedJobSites(employeeId, employees.get(employeeId).today(clock)).stream()
                .map(OrganizationMapper::assigned)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<JobSiteResponse> list(@Nullable UUID projectId, @Nullable Boolean active, Pageable pageable) {
        access.requireRead();
        Page<JobSite> result = jobSites.search(projectId, active,
                Pagination.restrictSort(pageable, SORTABLE, Sort.by("name")));
        Map<UUID, IdName> projectNames = projectNames(result.map(JobSite::getProjectId).toSet());
        return PageResponse.of(result, site -> OrganizationMapper.jobSite(site, projectNames.get(site.getProjectId())));
    }

    @Transactional(readOnly = true)
    public JobSiteResponse get(UUID jobSiteId) {
        access.requireRead();
        JobSite site = load(jobSiteId);
        return OrganizationMapper.jobSite(site, projectRef(site.getProjectId()));
    }

    @Transactional
    public JobSiteResponse create(CreateJobSiteRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        IdName project = projects.findById(request.projectId()).map(p -> new IdName(p.getId(), p.getName()))
                .orElseThrow(() -> ApiException.invalidField("projectId", FieldErrorCode.INVALID));
        String name = request.name().strip();
        if (jobSites.existsByProjectIdAndNameIgnoreCase(request.projectId(), name)) {
            throw duplicateName();
        }
        requireCoordinates(request.latitude(), request.longitude());
        JobSite site = new JobSite(request.projectId(), name, clock.instant());
        site.update(name, request.description(), request.addressLine(), request.postalCode(), request.city(),
                request.countryCode(), request.latitude(), request.longitude(), true, clock.instant());
        jobSites.save(site);
        audit.record("JOB_SITE_CREATED", "JOB_SITE", site.getId(), null, Map.of("projectId", request.projectId()));
        return OrganizationMapper.jobSite(site, project);
    }

    @Transactional
    public JobSiteResponse update(UUID jobSiteId, UpdateJobSiteRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        JobSite site = load(jobSiteId);
        Versions.require(site.getVersion(), request.version());
        String name = request.name().strip();
        if (!name.equalsIgnoreCase(site.getName())
                && jobSites.existsByProjectIdAndNameIgnoreCase(site.getProjectId(), name)) {
            throw duplicateName();
        }
        requireCoordinates(request.latitude(), request.longitude());
        site.update(name, request.description(), request.addressLine(), request.postalCode(), request.city(),
                request.countryCode(), request.latitude(), request.longitude(), request.active(), clock.instant());
        jobSites.saveAndFlush(site);
        audit.record("JOB_SITE_UPDATED", "JOB_SITE", jobSiteId, null, Map.of("active", request.active()));
        return OrganizationMapper.jobSite(site, projectRef(site.getProjectId()));
    }

    private JobSite load(UUID jobSiteId) {
        return jobSites.findById(jobSiteId).orElseThrow(() -> ApiException.notFound("Job site not found."));
    }

    private IdName projectRef(UUID projectId) {
        return projects.findById(projectId).map(p -> new IdName(p.getId(), p.getName())).orElseThrow();
    }

    private Map<UUID, IdName> projectNames(Set<UUID> projectIds) {
        Map<UUID, IdName> names = new HashMap<>();
        if (!projectIds.isEmpty()) {
            projects.findAllByIdIn(projectIds).forEach(p -> names.put(p.getId(), new IdName(p.getId(), p.getName())));
        }
        return names;
    }

    private static void requireCoordinates(@Nullable Double latitude, @Nullable Double longitude) {
        if ((latitude == null) != (longitude == null)) {
            throw ApiException.invalidField(latitude == null ? "latitude" : "longitude", FieldErrorCode.REQUIRED);
        }
    }

    private static ApiException duplicateName() {
        return new ApiException(ErrorCode.CONFLICT, "Job site name already used in this project.",
                List.of(new ApiFieldError("name", FieldErrorCode.NOT_ALLOWED)));
    }
}
