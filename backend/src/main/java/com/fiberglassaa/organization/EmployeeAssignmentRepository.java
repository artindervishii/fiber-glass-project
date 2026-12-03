package com.fiberglassaa.organization;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeeAssignmentRepository extends JpaRepository<EmployeeAssignment, UUID> {

    /**
     * Whether an assignment valid on the date covers the job site: either the site itself or its whole
     * project. The site must be active and its project ACTIVE.
     */
    @Query("""
            select count(a) > 0 from EmployeeAssignment a, JobSite j, Project p
            where a.employeeId = :employeeId and j.id = :jobSiteId and p.id = j.projectId
              and a.projectId = j.projectId and (a.jobSiteId is null or a.jobSiteId = j.id)
              and j.active = true and p.status = com.fiberglassaa.organization.api.ProjectStatus.ACTIVE
              and a.validFrom <= :date and (a.validTo is null or a.validTo >= :date)""")
    boolean isAssigned(@Param("employeeId") UUID employeeId, @Param("jobSiteId") UUID jobSiteId,
                       @Param("date") LocalDate date);

    /** Rows of (job site, project name, assignment's job site ID or null) for assignments valid on the date. */
    @Query("""
            select j, p.name, a.jobSiteId from EmployeeAssignment a, JobSite j, Project p
            where a.employeeId = :employeeId and p.id = a.projectId and j.projectId = a.projectId
              and (a.jobSiteId is null or a.jobSiteId = j.id)
              and j.active = true and p.status = com.fiberglassaa.organization.api.ProjectStatus.ACTIVE
              and a.validFrom <= :date and (a.validTo is null or a.validTo >= :date)""")
    List<Object[]> findAssignedJobSites(@Param("employeeId") UUID employeeId, @Param("date") LocalDate date);

    /** Whether the employee has an assignment from the team assignment that has not ended before the date. */
    @Query("""
            select count(a) > 0 from EmployeeAssignment a
            where a.teamAssignmentId = :teamAssignmentId and a.employeeId = :employeeId
              and (a.validTo is null or a.validTo >= :date)""")
    boolean hasNotEndedFromTeam(@Param("teamAssignmentId") UUID teamAssignmentId, @Param("employeeId") UUID employeeId,
                                @Param("date") LocalDate date);

    /** The employee's assignments created by the team's assignments that have not ended before the date. */
    @Query("""
            select a from EmployeeAssignment a, ProjectTeamAssignment t
            where t.id = a.teamAssignmentId and t.teamId = :teamId and a.employeeId = :employeeId
              and (a.validTo is null or a.validTo >= :date)""")
    List<EmployeeAssignment> findNotEndedFromTeam(@Param("teamId") UUID teamId, @Param("employeeId") UUID employeeId,
                                                  @Param("date") LocalDate date);

    @Query("select a.employeeId from EmployeeAssignment a where a.teamAssignmentId = :teamAssignmentId")
    List<UUID> findEmployeeIdsByTeamAssignment(@Param("teamAssignmentId") UUID teamAssignmentId);

    @Modifying
    @Query("delete from EmployeeAssignment a where a.teamAssignmentId = :teamAssignmentId")
    int deleteByTeamAssignment(@Param("teamAssignmentId") UUID teamAssignmentId);

    @Query("""
            select a from EmployeeAssignment a
            where (:employeeId is null or a.employeeId = :employeeId)
              and (:projectId is null or a.projectId = :projectId)
              and (:jobSiteId is null or a.jobSiteId = :jobSiteId)
              and (cast(:activeOn as LocalDate) is null
                   or (a.validFrom <= :activeOn and (a.validTo is null or a.validTo >= :activeOn)))""")
    Page<EmployeeAssignment> search(@Param("employeeId") UUID employeeId, @Param("projectId") UUID projectId,
                                    @Param("jobSiteId") UUID jobSiteId, @Param("activeOn") LocalDate activeOn,
                                    Pageable pageable);
}
