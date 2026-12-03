package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.api.AssignmentResponse;
import com.fiberglassaa.organization.api.CreateAssignmentRequest;
import com.fiberglassaa.organization.api.UpdateAssignmentRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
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
public class AssignmentService {

    private static final Set<String> SORTABLE = Set.of("validFrom", "validTo", "createdAt");

    private final EmployeeAssignmentRepository assignments;
    private final ProjectRepository projects;
    private final JobSiteRepository jobSites;
    private final EmployeeDirectory employees;
    private final OrganizationAccess access;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public AssignmentService(EmployeeAssignmentRepository assignments, ProjectRepository projects,
                             JobSiteRepository jobSites, EmployeeDirectory employees, OrganizationAccess access,
                             AccessScope accessScope, AuditService audit, Clock clock) {
        this.assignments = assignments;
        this.projects = projects;
        this.jobSites = jobSites;
        this.employees = employees;
        this.access = access;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    /** Managers and HR see all assignments; supervisors filter by an employee of their teams. */
    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> list(@Nullable UUID employeeId, @Nullable UUID projectId,
                                                 @Nullable UUID jobSiteId, @Nullable LocalDate activeOn,
                                                 Pageable pageable) {
        if (!access.readsAllEmployees()) {
            if (employeeId == null) {
                throw ApiException.invalidField("employeeId", FieldErrorCode.REQUIRED);
            }
            accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        }
        Page<EmployeeAssignment> result = assignments.search(employeeId, projectId, jobSiteId, activeOn,
                Pagination.restrictSort(pageable, SORTABLE, Sort.by(Sort.Direction.DESC, "validFrom")));
        Set<UUID> employeeIds = new HashSet<>();
        Set<UUID> projectIds = new HashSet<>();
        Set<UUID> siteIds = new HashSet<>();
        result.forEach(a -> {
            employeeIds.add(a.getEmployeeId());
            projectIds.add(a.getProjectId());
            if (a.getJobSiteId() != null) {
                siteIds.add(a.getJobSiteId());
            }
        });
        Map<UUID, EmployeeRef> people = employees.refs(employeeIds);
        Map<UUID, IdName> projectNames = new HashMap<>();
        if (!projectIds.isEmpty()) {
            projects.findAllByIdIn(projectIds).forEach(p -> projectNames.put(p.getId(), new IdName(p.getId(), p.getName())));
        }
        Map<UUID, IdName> siteNames = new HashMap<>();
        if (!siteIds.isEmpty()) {
            jobSites.findAllByIdIn(siteIds).forEach(s -> siteNames.put(s.getId(), new IdName(s.getId(), s.getName())));
        }
        return PageResponse.of(result, a -> OrganizationMapper.assignment(a, people.get(a.getEmployeeId()),
                projectNames.get(a.getProjectId()), a.getJobSiteId() == null ? null : siteNames.get(a.getJobSiteId())));
    }

    @Transactional
    public AssignmentResponse create(CreateAssignmentRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        if (!employees.exists(request.employeeId())) {
            throw ApiException.invalidField("employeeId", FieldErrorCode.INVALID);
        }
        Project project = projects.findById(request.projectId())
                .orElseThrow(() -> ApiException.invalidField("projectId", FieldErrorCode.INVALID));
        requireSiteOfProject(request.jobSiteId(), project.getId());
        requireDates(request.validFrom(), request.validTo());
        EmployeeAssignment assignment = assignments.save(new EmployeeAssignment(request.employeeId(), project.getId(),
                request.jobSiteId(), request.validFrom(), request.validTo(), clock.instant()));
        audit.record("ASSIGNMENT_CREATED", "EMPLOYEE_ASSIGNMENT", assignment.getId(), request.employeeId(),
                Map.of("projectId", project.getId(), "validFrom", request.validFrom()));
        return toResponse(assignment);
    }

    @Transactional
    public AssignmentResponse update(UUID assignmentId, UpdateAssignmentRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        EmployeeAssignment assignment = load(assignmentId);
        Versions.require(assignment.getVersion(), request.version());
        requireSiteOfProject(request.jobSiteId(), assignment.getProjectId());
        requireDates(request.validFrom(), request.validTo());
        assignment.update(request.jobSiteId(), request.validFrom(), request.validTo(), clock.instant());
        assignments.saveAndFlush(assignment);
        audit.record("ASSIGNMENT_UPDATED", "EMPLOYEE_ASSIGNMENT", assignmentId, assignment.getEmployeeId(), Map.of());
        return toResponse(assignment);
    }

    @Transactional
    public void delete(UUID assignmentId) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        EmployeeAssignment assignment = load(assignmentId);
        assignments.delete(assignment);
        audit.record("ASSIGNMENT_DELETED", "EMPLOYEE_ASSIGNMENT", assignmentId, assignment.getEmployeeId(), Map.of());
    }

    private AssignmentResponse toResponse(EmployeeAssignment assignment) {
        Project project = projects.findById(assignment.getProjectId()).orElseThrow();
        IdName site = assignment.getJobSiteId() == null ? null : jobSites.findById(assignment.getJobSiteId())
                .map(s -> new IdName(s.getId(), s.getName())).orElse(null);
        return OrganizationMapper.assignment(assignment, employees.ref(assignment.getEmployeeId()),
                new IdName(project.getId(), project.getName()), site);
    }

    private EmployeeAssignment load(UUID assignmentId) {
        return assignments.findById(assignmentId).orElseThrow(() -> ApiException.notFound("Assignment not found."));
    }

    private void requireSiteOfProject(@Nullable UUID jobSiteId, UUID projectId) {
        if (jobSiteId != null && jobSites.findById(jobSiteId).filter(s -> s.getProjectId().equals(projectId)).isEmpty()) {
            throw ApiException.invalidField("jobSiteId", FieldErrorCode.INVALID);
        }
    }

    private static void requireDates(LocalDate from, @Nullable LocalDate to) {
        if (to != null && to.isBefore(from)) {
            throw ApiException.invalidField("validTo", FieldErrorCode.NOT_ALLOWED);
        }
    }
}
