package com.fiberglassaa.notifications;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface AnnouncementRepository extends JpaRepository<Announcement, UUID> {

    @Query("select count(a) > 0 from Announcement a join a.recipientIds r where a.id = :id and r = :employeeId")
    boolean isRecipient(@Param("id") UUID announcementId, @Param("employeeId") UUID employeeId);

    @Query("select r from Announcement a join a.recipientIds r where a.id = :id")
    List<UUID> findRecipientIds(@Param("id") UUID announcementId);

    /** [announcementId, employeeId] for every recipient of the given announcements. */
    @Query("select a.id, r from Announcement a join a.recipientIds r where a.id in :ids")
    List<Object[]> findRecipients(@Param("ids") Collection<UUID> announcementIds);
}
