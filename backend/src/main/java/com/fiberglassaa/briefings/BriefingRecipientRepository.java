package com.fiberglassaa.briefings;

import jakarta.persistence.LockModeType;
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

    /** After a due-date change the date-based reminders of pending recipients come again. */
    @Modifying
    @Query(value = """
            update briefing_recipients set due_soon_reminded_at = null, overdue_reminded_at = null
            where briefing_id = :briefingId and confirmed_at is null""", nativeQuery = true)
    int resetDateReminders(@Param("briefingId") UUID briefingId);
}
