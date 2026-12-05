package com.fiberglassaa.briefings;

import jakarta.persistence.LockModeType;
import com.fiberglassaa.briefings.api.BriefingStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface BriefingRecipientRepository extends JpaRepository<BriefingRecipient, UUID> {

    List<BriefingRecipient> findByBriefingId(UUID briefingId);

    List<BriefingRecipient> findByEmployeeId(UUID employeeId);

    Optional<BriefingRecipient> findByBriefingIdAndEmployeeId(UUID briefingId, UUID employeeId);

    /** The caller's recipient row, locked so concurrent confirmations of one person run one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from BriefingRecipient r where r.briefingId = :briefingId and r.employeeId = :employeeId")
    Optional<BriefingRecipient> findForUpdate(@Param("briefingId") UUID briefingId,
                                              @Param("employeeId") UUID employeeId);

    boolean existsByBriefingIdAndEmployeeIdIn(UUID briefingId, Collection<UUID> employeeIds);

    /** Per briefing: recipients, confirmed, pending (all recipients, or those among {@code employeeIds}). */
    @Query("""
            select r.briefingId, count(r), count(r.confirmedAt)
            from BriefingRecipient r
            where r.briefingId in :briefingIds and (:allRecipients = true or r.employeeId in :employeeIds)
            group by r.briefingId""")
    List<Object[]> countByBriefing(@Param("briefingIds") Collection<UUID> briefingIds,
                                   @Param("allRecipients") boolean allRecipients,
                                   @Param("employeeIds") Collection<UUID> employeeIds);

    @Query("select r.employeeId from BriefingRecipient r where r.briefingId = :briefingId and r.confirmedAt is null")
    List<UUID> findPendingEmployeeIds(@Param("briefingId") UUID briefingId);

    long countByBriefingIdAndConfirmedAtIsNull(UUID briefingId);

    /** Pending recipients (all, or those among {@code employeeIds}) of briefings in the status due before a day. */
    @Query("""
            select count(r) from BriefingRecipient r, Briefing b
            where b.id = r.briefingId and b.status = :status and b.dueOn < :today and r.confirmedAt is null
              and (:allRecipients = true or r.employeeId in :employeeIds)""")
    long countOverdue(@Param("status") BriefingStatus status, @Param("today") LocalDate today,
                      @Param("allRecipients") boolean allRecipients,
                      @Param("employeeIds") Collection<UUID> employeeIds);

    /** Briefings in the status with a pending recipient (all, or among {@code employeeIds}). */
    @Query("""
            select count(distinct b.id) from BriefingRecipient r, Briefing b
            where b.id = r.briefingId and b.status = :status and r.confirmedAt is null
              and (:allRecipients = true or r.employeeId in :employeeIds)""")
    long countWithPending(@Param("status") BriefingStatus status, @Param("allRecipients") boolean allRecipients,
                          @Param("employeeIds") Collection<UUID> employeeIds);

    /**
     * Marks the "due soon" reminder of pending recipients that have not had it and were added before
     * {@code addedBefore}, and returns their employees. Atomic, so each is reminded once even if two runs overlap.
     */
    @Query(value = """
            update briefing_recipients set due_soon_reminded_at = :now
            where briefing_id = :briefingId and confirmed_at is null and due_soon_reminded_at is null
              and added_at < :addedBefore
            returning employee_id""", nativeQuery = true)
    List<UUID> markDueSoonReminded(@Param("briefingId") UUID briefingId, @Param("addedBefore") Instant addedBefore,
                                   @Param("now") Instant now);

    /** Like {@link #markDueSoonReminded} for the reminder on the first overdue day. */
    @Query(value = """
            update briefing_recipients set overdue_reminded_at = :now
            where briefing_id = :briefingId and confirmed_at is null and overdue_reminded_at is null
              and added_at < :addedBefore
            returning employee_id""", nativeQuery = true)
    List<UUID> markOverdueReminded(@Param("briefingId") UUID briefingId, @Param("addedBefore") Instant addedBefore,
                                   @Param("now") Instant now);

    /** After a due-date change the date-based reminders of pending recipients come again. */
    @Modifying
    @Query(value = """
            update briefing_recipients set due_soon_reminded_at = null, overdue_reminded_at = null
            where briefing_id = :briefingId and confirmed_at is null""", nativeQuery = true)
    int resetDateReminders(@Param("briefingId") UUID briefingId);
}
