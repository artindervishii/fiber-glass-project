package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.TargetScreen;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Optional<Notification> findByIdAndEmployeeId(UUID id, UUID employeeId);

    /** The employee's notifications; optionally only unread ones, one priority, or the ones pinned at {@code now}. */
    @Query("""
            select n from Notification n
            where n.employeeId = :employeeId
            and (:unreadOnly = false or n.readAt is null)
            and (:priority is null or n.priority = :priority)
            and (:pinnedOnly = false or n.pinnedUntil > :now)""")
    Page<Notification> findMine(@Param("employeeId") UUID employeeId, @Param("unreadOnly") boolean unreadOnly,
                                @Param("priority") @Nullable AnnouncementPriority priority,
                                @Param("pinnedOnly") boolean pinnedOnly, @Param("now") Instant now, Pageable pageable);

    long countByEmployeeIdAndReadAtIsNull(UUID employeeId);

    /** [targetId, count] of read notifications per target, for the given targets of one screen. */
    @Query("""
            select n.targetId, count(n) from Notification n
            where n.targetScreen = :screen and n.targetId in :targetIds and n.readAt is not null
            group by n.targetId""")
    List<Object[]> countReadByTarget(@Param("screen") TargetScreen screen,
                                     @Param("targetIds") Collection<UUID> targetIds);

    boolean existsByEmployeeIdAndSourceKey(UUID employeeId, String sourceKey);

    /** [targetId, employeeId] of read notifications, for the given targets of one screen. */
    @Query("""
            select n.targetId, n.employeeId from Notification n
            where n.targetScreen = :screen and n.targetId in :targetIds and n.readAt is not null""")
    List<Object[]> findReaders(@Param("screen") TargetScreen screen, @Param("targetIds") Collection<UUID> targetIds);

    @Query("select n from Notification n where n.targetScreen = :screen and n.targetId in :targetIds")
    List<Notification> findByTargets(@Param("screen") TargetScreen screen,
                                     @Param("targetIds") Collection<UUID> targetIds);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Notification n set n.readAt = :now
            where n.employeeId = :employeeId and n.targetScreen = :screen and n.targetId = :targetId
            and n.readAt is null""")
    int markTargetRead(@Param("employeeId") UUID employeeId, @Param("screen") TargetScreen screen,
                       @Param("targetId") UUID targetId, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Notification n set n.readAt = :now where n.employeeId = :employeeId and n.readAt is null")
    int markAllRead(@Param("employeeId") UUID employeeId, @Param("now") Instant now);
}
