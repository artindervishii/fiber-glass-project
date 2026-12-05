package com.fiberglassaa.qualifications;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface QualificationRepository extends JpaRepository<Qualification, UUID> {

    List<Qualification> findByEmployeeId(UUID employeeId);

    List<Qualification> findByEmployeeIdIn(Collection<UUID> employeeIds);

    boolean existsByTypeId(UUID typeId);

    @Query("select distinct q.typeId from Qualification q")
    List<UUID> findTypeIdsInUse();

    /** Records with an expiry date whose expiry has not been reported yet (the reminder job's candidates). */
    @Query("select q from Qualification q where q.expiresOn is not null and q.expiredNotifiedAt is null")
    List<Qualification> findPendingReminders();

    List<Qualification> findByEmployeeIdAndTypeId(UUID employeeId, UUID typeId);

    /*
     * The reminder flags are set without touching the version, so the daily job never makes an edit that is open in
     * the dashboard fail. The expiry date in the condition makes a record changed in the meantime stay unmarked.
     */

    /** Marks the expiring-soon reminder as sent; 1 when this call marked it, 0 when it was sent or the date changed. */
    @Modifying
    @Query(value = """
            update qualifications set expiring_notified_at = :now
            where id = :id and expires_on = :expiresOn and expiring_notified_at is null""", nativeQuery = true)
    int markExpiringNotified(@Param("id") UUID id, @Param("expiresOn") LocalDate expiresOn, @Param("now") Instant now);

    /** Marks the expiry as reported (and the expiring-soon reminder with it); 1 when this call marked it. */
    @Modifying
    @Query(value = """
            update qualifications
            set expiring_notified_at = coalesce(expiring_notified_at, :now), expired_notified_at = :now
            where id = :id and expires_on = :expiresOn and expired_notified_at is null""", nativeQuery = true)
    int markExpiredNotified(@Param("id") UUID id, @Param("expiresOn") LocalDate expiresOn, @Param("now") Instant now);
}
