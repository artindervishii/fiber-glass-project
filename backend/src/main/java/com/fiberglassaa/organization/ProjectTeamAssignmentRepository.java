package com.fiberglassaa.organization;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface ProjectTeamAssignmentRepository extends JpaRepository<ProjectTeamAssignment, UUID> {

    @Query("""
            select a from ProjectTeamAssignment a where a.projectId = :projectId
            order by a.validFrom desc, a.id desc""")
    List<ProjectTeamAssignment> findByProject(@Param("projectId") UUID projectId);

    Optional<ProjectTeamAssignment> findByIdAndProjectId(UUID id, UUID projectId);

    /** Whether the team has an assignment to the project overlapping the dates ({@code to} null: open-ended). */
    @Query("""
            select count(a) > 0 from ProjectTeamAssignment a
            where a.projectId = :projectId and a.teamId = :teamId
              and (a.validTo is null or a.validTo >= :from)
              and (cast(:to as LocalDate) is null or a.validFrom <= :to)""")
    boolean overlaps(@Param("projectId") UUID projectId, @Param("teamId") UUID teamId,
                     @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** The team's assignments that have not ended before the date. */
    @Query("""
            select a from ProjectTeamAssignment a
            where a.teamId = :teamId and (a.validTo is null or a.validTo >= :date)""")
    List<ProjectTeamAssignment> findNotEndedOfTeam(@Param("teamId") UUID teamId, @Param("date") LocalDate date);
}
