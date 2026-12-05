package com.fiberglassaa.attendance;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface WorkSessionRepository extends JpaRepository<WorkSession, UUID> {

    List<WorkSession> findByEmployeeIdAndStartedAtGreaterThanEqual(UUID employeeId, Instant from);

    /** Sessions that started before {@code at} and were still open at {@code at} (or ended exactly then). */
    @Query("""
            select s from WorkSession s
            where s.employeeId = :employeeId and s.startedAt < :at and (s.endedAt is null or s.endedAt >= :at)
            order by s.startedAt""")
    List<WorkSession> findSpanning(@Param("employeeId") UUID employeeId, @Param("at") Instant at);

    List<WorkSession> findByEmployeeIdAndWorkDateBetweenOrderByStartedAt(UUID employeeId, LocalDate from, LocalDate to);

    List<WorkSession> findByEmployeeIdInAndWorkDateBetweenOrderByStartedAt(Collection<UUID> employeeIds,
                                                                          LocalDate from, LocalDate to);

    Optional<WorkSession> findByIdAndEmployeeId(UUID id, UUID employeeId);

    Optional<WorkSession> findByEmployeeIdAndEndKind(UUID employeeId, SessionEndKind endKind);

    /** With their breaks in the same query (one statement for any number of employees). */
    @EntityGraph(attributePaths = "breaks")
    List<WorkSession> findByEmployeeIdInAndEndKind(Collection<UUID> employeeIds, SessionEndKind endKind);

    List<WorkSession> findByEndKind(SessionEndKind endKind);

    /** Sessions without a clock-out: stopped by the system, or still open past their day. */
    @Query("""
            select s from WorkSession s
            where s.employeeId in :employeeIds
              and (s.endKind = com.fiberglassaa.attendance.SessionEndKind.AUTO_STOPPED or s.overdue = true)
            order by s.workDate, s.startedAt""")
    List<WorkSession> findMissingClockOuts(@Param("employeeIds") Collection<UUID> employeeIds);

    /** Clock-outs of the given employees at the job site on the day (for the suggested end time). */
    @Query("""
            select s.endedAt from WorkSession s
            where s.employeeId in :employeeIds and s.jobSiteId = :jobSiteId and s.workDate = :date
              and s.endKind = com.fiberglassaa.attendance.SessionEndKind.STOPPED""")
    List<Instant> findClockOuts(@Param("employeeIds") Collection<UUID> employeeIds,
                                @Param("jobSiteId") UUID jobSiteId, @Param("date") LocalDate date);

    Optional<WorkSession> findFirstByEmployeeIdAndJobSiteIdIsNotNullOrderByStartedAtDesc(UUID employeeId);

    /** Sessions at a job site on a work day, with their breaks (the crew of a daily site report). */
    @EntityGraph(attributePaths = "breaks")
    List<WorkSession> findByJobSiteIdAndWorkDateOrderByStartedAt(UUID jobSiteId, LocalDate workDate);

    /** Rows of [job site ID, work date, number of employees] for days with sessions at a job site. */
    @Query("""
            select s.jobSiteId, s.workDate, count(distinct s.employeeId) from WorkSession s
            where s.jobSiteId is not null and s.workDate between :from and :to
            group by s.jobSiteId, s.workDate""")
    List<Object[]> countCrews(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
