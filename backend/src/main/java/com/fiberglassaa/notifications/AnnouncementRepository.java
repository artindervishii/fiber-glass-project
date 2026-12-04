package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.AnnouncementStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface AnnouncementRepository extends JpaRepository<Announcement, UUID> {

    /** Locks the announcement for a change, so a change and the scheduled send happen one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Announcement a where a.id = :id")
    Optional<Announcement> lockById(@Param("id") UUID id);

    /** Scheduled announcements due at {@code now}, oldest first and locked; ones another server is sending are skipped. */
    @Query(value = """
            select * from announcements
            where status = 'SCHEDULED' and scheduled_for <= :now
            order by scheduled_for
            limit :limit
            for update skip locked""", nativeQuery = true)
    List<Announcement> lockDue(@Param("now") Instant now, @Param("limit") int limit);

    /**
     * The history with its filters. An announcement's time is when it was sent, when it is scheduled for, or when a
     * draft was last saved; {@code from} and {@code to} bound it (to exclusive). The order comes from the pageable.
     */
    @Query("""
            select a from Announcement a
            where a.status in :statuses
            and (:audience is null or a.audience = :audience)
            and (:priority is null or a.priority = :priority)
            and (:teamId is null or exists (
                select b.id from Announcement b join b.teams t where b.id = a.id and t.teamId = :teamId))
            and coalesce(a.publishedAt, a.scheduledFor, a.updatedAt) >= :from
            and coalesce(a.publishedAt, a.scheduledFor, a.updatedAt) < :to
            and (:pattern is null or lower(a.title) like :pattern or lower(a.body) like :pattern)""")
    Page<Announcement> search(@Param("statuses") Collection<AnnouncementStatus> statuses,
                              @Param("audience") @Nullable AnnouncementAudience audience,
                              @Param("priority") @Nullable AnnouncementPriority priority,
                              @Param("teamId") @Nullable UUID teamId, @Param("from") Instant from,
                              @Param("to") Instant to, @Param("pattern") @Nullable String pattern, Pageable pageable);

    @Query("select count(a) > 0 from Announcement a join a.recipientIds r where a.id = :id and r = :employeeId")
    boolean isRecipient(@Param("id") UUID announcementId, @Param("employeeId") UUID employeeId);

    @Query("select r from Announcement a join a.recipientIds r where a.id = :id")
    List<UUID> findRecipientIds(@Param("id") UUID announcementId);

    /** [announcementId, employeeId] for every recipient of the given announcements. */
    @Query("select a.id, r from Announcement a join a.recipientIds r where a.id in :ids")
    List<Object[]> findRecipients(@Param("ids") Collection<UUID> announcementIds);
}
