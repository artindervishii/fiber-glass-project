package com.fiberglassaa.organization;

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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Job-site assignment lookups for other modules (attendance validation, job site picker, references). */
@Service
@Transactional(readOnly = true)
public class AssignmentDirectory {

    private final EmployeeAssignmentRepository assignments;
    private final JobSiteRepository jobSites;

    public AssignmentDirectory(EmployeeAssignmentRepository assignments, JobSiteRepository jobSites) {
        this.assignments = assignments;
        this.jobSites = jobSites;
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
}
