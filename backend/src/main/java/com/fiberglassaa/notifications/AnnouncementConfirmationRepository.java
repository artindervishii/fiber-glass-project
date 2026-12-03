package com.fiberglassaa.notifications;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface AnnouncementConfirmationRepository extends JpaRepository<AnnouncementConfirmation, AnnouncementConfirmation.Key> {

    /** Records the confirmation unless there is one already; 1 when it was recorded now. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            insert into announcement_confirmations (announcement_id, employee_id, confirmed_at)
            values (:announcementId, :employeeId, :now)
            on conflict (announcement_id, employee_id) do nothing""", nativeQuery = true)
    int confirm(@Param("announcementId") UUID announcementId, @Param("employeeId") UUID employeeId,
                @Param("now") Instant now);

    @Query("select c from AnnouncementConfirmation c where c.key.announcementId in :announcementIds")
    List<AnnouncementConfirmation> findByAnnouncementIds(@Param("announcementIds") Collection<UUID> announcementIds);

    @Query("""
            select c from AnnouncementConfirmation c
            where c.key.announcementId = :announcementId and c.key.employeeId = :employeeId""")
    List<AnnouncementConfirmation> findOne(@Param("announcementId") UUID announcementId,
                                           @Param("employeeId") UUID employeeId);
}
