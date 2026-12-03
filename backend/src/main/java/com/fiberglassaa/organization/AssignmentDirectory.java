package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.JobSiteRef;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Job-site assignment lookups for other modules (attendance validation, job site picker, references). */
@Service
@Transactional(readOnly = true)
public class AssignmentDirectory {

    private final EmployeeAssignmentRepository assignments;
    private final JobSiteRepository jobSites;
    private final ProjectRepository projects;

    public AssignmentDirectory(EmployeeAssignmentRepository assignments, JobSiteRepository jobSites,
                               ProjectRepository projects) {
        this.assignments = assignments;
        this.jobSites = jobSites;
        this.projects = projects;
    }

    /**
     * Whether the employee may work at the job site on the date: an assignment valid that day covers the
     * site or its whole project, the site is active and its project ACTIVE.
     */
    public boolean isAssigned(UUID employeeId, UUID jobSiteId, LocalDate date) {
        return assignments.isAssigned(employeeId, jobSiteId, date);
    }

    /** Job sites the employee may work at on the date, explicit assignments first, then by name. */
    public List<AssignedJobSite> assignedJobSites(UUID employeeId, LocalDate date) {
        Map<UUID, AssignedJobSite> byId = new LinkedHashMap<>();
        for (Object[] row : assignments.findAssignedJobSites(employeeId, date)) {
            JobSite site = (JobSite) row[0];
            boolean explicit = row[2] != null;
            AssignedJobSite existing = byId.get(site.getId());
            if (existing == null || (explicit && !existing.assignedToday())) {
                byId.put(site.getId(), new AssignedJobSite(site.getId(), site.getName(), site.getDescription(),
                        site.getAddressLine(), site.getPostalCode(), site.getCity(), site.getLatitude(),
                        site.getLongitude(), site.getProjectId(), (String) row[1], explicit));
            }
        }
        return byId.values().stream()
                .sorted(Comparator.comparing(AssignedJobSite::assignedToday).reversed()
                        .thenComparing(AssignedJobSite::name))
                .toList();
    }

    public Optional<JobSiteRef> jobSiteRef(UUID jobSiteId) {
        return jobSites.findById(jobSiteId).map(JobSite::toRef);
    }

    /** References for many job sites in one query; unknown IDs are left out. */
    public Map<UUID, JobSiteRef> jobSiteRefs(Collection<UUID> jobSiteIds) {
        Map<UUID, JobSiteRef> result = new HashMap<>();
        if (!jobSiteIds.isEmpty()) {
            jobSites.findAllByIdIn(Set.copyOf(jobSiteIds)).forEach(site -> result.put(site.getId(), site.toRef()));
        }
        return result;
    }

    /** Job sites with their project and position, in one query each; unknown IDs are left out. */
    public Map<UUID, JobSiteLocation> jobSiteLocations(Collection<UUID> jobSiteIds) {
        if (jobSiteIds.isEmpty()) {
            return Map.of();
        }
        List<JobSite> sites = jobSites.findAllByIdIn(Set.copyOf(jobSiteIds));
        Map<UUID, Project> projectsById = projects.findAllByIdIn(sites.stream().map(JobSite::getProjectId)
                .collect(Collectors.toSet())).stream().collect(Collectors.toMap(Project::getId, Function.identity()));
        Map<UUID, JobSiteLocation> result = new HashMap<>();
        for (JobSite site : sites) {
            Project project = projectsById.get(site.getProjectId());
            if (project != null) {
                result.put(site.getId(), new JobSiteLocation(site.getId(), site.getName(),
                        new IdName(project.getId(), project.getName()), site.getLatitude(), site.getLongitude(),
                        address(site)));
            }
        }
        return result;
    }

    /** "Street 1, 04155 Leipzig" from the parts that are set; null when none is. */
    private static @Nullable String address(JobSite site) {
        String place = Stream.of(site.getPostalCode(), site.getCity())
                .filter(part -> part != null && !part.isBlank()).collect(Collectors.joining(" "));
        String joined = Stream.of(site.getAddressLine(), place)
                .filter(part -> part != null && !part.isBlank()).collect(Collectors.joining(", "));
        return joined.isEmpty() ? null : joined;
    }
}
