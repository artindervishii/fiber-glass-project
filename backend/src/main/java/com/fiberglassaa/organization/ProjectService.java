package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.api.CreateProjectRequest;
import com.fiberglassaa.organization.api.ProjectResponse;
import com.fiberglassaa.organization.api.ProjectStatus;
import com.fiberglassaa.organization.api.UpdateProjectRequest;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private static final Set<String> SORTABLE = Set.of("name", "code", "startsOn", "createdAt");

    private final ProjectRepository projects;
    private final JobSiteRepository jobSites;
    private final OrganizationAccess access;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public ProjectService(ProjectRepository projects, JobSiteRepository jobSites, OrganizationAccess access,
                          AccessScope accessScope, AuditService audit, Clock clock) {
        this.projects = projects;
        this.jobSites = jobSites;
        this.access = access;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProjectResponse> list(@Nullable ProjectStatus status, @Nullable String search,
                                              Pageable pageable) {
        access.requireRead();
        Page<Project> result = projects.search(status, Search.containsPattern(search),
                Pagination.restrictSort(pageable, SORTABLE, Sort.by("name")));
        Map<UUID, Integer> counts = new HashMap<>();
        List<UUID> ids = result.map(Project::getId).getContent();
        if (!ids.isEmpty()) {
            jobSites.countByProjectIds(ids).forEach(row -> counts.put((UUID) row[0], ((Number) row[1]).intValue()));
        }
        return PageResponse.of(result, project -> OrganizationMapper.project(project,
                counts.getOrDefault(project.getId(), 0)));
    }

    @Transactional(readOnly = true)
    public ProjectResponse get(UUID projectId) {
        access.requireRead();
        Project project = load(projectId);
        return OrganizationMapper.project(project, (int) jobSites.countByProjectId(projectId));
    }

    @Transactional
    public ProjectResponse create(CreateProjectRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        requireDates(request.startsOn(), request.endsOn());
        if (projects.existsByCodeIgnoreCase(request.code())) {
            throw new ApiException(ErrorCode.CONFLICT, "Project code already in use.",
                    List.of(new ApiFieldError("code", FieldErrorCode.NOT_ALLOWED)));
        }
        Project project = new Project(request.code().strip(), request.name().strip(),
                Objects.requireNonNullElse(request.status(), ProjectStatus.ACTIVE), clock.instant());
        project.update(project.getName(), request.description(), request.clientName(), project.getStatus(),
                request.startsOn(), request.endsOn(), clock.instant());
        projects.save(project);
        audit.record("PROJECT_CREATED", "PROJECT", project.getId(), null, Map.of("code", project.getCode()));
        return OrganizationMapper.project(project, 0);
    }

    @Transactional
    public ProjectResponse update(UUID projectId, UpdateProjectRequest request) {
        accessScope.require(GlobalPermission.PROJECTS_MANAGE);
        Project project = load(projectId);
        Versions.require(project.getVersion(), request.version());
        requireDates(request.startsOn(), request.endsOn());
        project.update(request.name().strip(), request.description(), request.clientName(), request.status(),
                request.startsOn(), request.endsOn(), clock.instant());
        projects.saveAndFlush(project);
        audit.record("PROJECT_UPDATED", "PROJECT", projectId, null, Map.of("status", request.status()));
        return OrganizationMapper.project(project, (int) jobSites.countByProjectId(projectId));
    }

    Project load(UUID projectId) {
        return projects.findById(projectId).orElseThrow(() -> ApiException.notFound("Project not found."));
    }

    private static void requireDates(@Nullable LocalDate startsOn, @Nullable LocalDate endsOn) {
        if (startsOn != null && endsOn != null && endsOn.isBefore(startsOn)) {
            throw ApiException.invalidField("endsOn", FieldErrorCode.NOT_ALLOWED);
        }
    }
}
