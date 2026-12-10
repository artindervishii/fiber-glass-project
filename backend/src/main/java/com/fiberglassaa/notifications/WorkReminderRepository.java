package com.fiberglassaa.notifications;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface WorkReminderRepository extends JpaRepository<WorkReminder, UUID> {

    /**
     * Claims the reminder before its push is queued. Returns 1 when this call claimed it and 0 when it was claimed
     * before; a concurrent claim waits on the unique index until the first one commits, then returns 0.
     */
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into work_reminders (employee_id, work_date, kind, due_at, created_at, pushed)
            values (:employeeId, :workDate, :kind, :dueAt, :now, false)
            on conflict (employee_id, work_date, kind) do nothing""", nativeQuery = true)
    int claim(@Param("employeeId") UUID employeeId, @Param("workDate") LocalDate workDate,
              @Param("kind") String kind, @Param("dueAt") Instant dueAt, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update WorkReminder r set r.pushed = true
            where r.employeeId = :employeeId and r.workDate = :workDate and r.kind = :kind""")
    int markPushed(@Param("employeeId") UUID employeeId, @Param("workDate") LocalDate workDate,
                   @Param("kind") WorkReminderKind kind);

    @Query("""
            select r from WorkReminder r
            where r.employeeId in :employeeIds and r.workDate between :from and :to""")
    List<WorkReminder> findHandled(@Param("employeeIds") Collection<UUID> employeeIds,
                                   @Param("from") LocalDate from, @Param("to") LocalDate to);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from WorkReminder r where r.workDate < :before")
    int deleteOlderThan(@Param("before") LocalDate before);
}
