package com.fiberglassaa.notifications;

import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.notifications.api.AlertCategory;
import com.fiberglassaa.notifications.api.AlertTargetType;
import com.fiberglassaa.notifications.api.AlertType;
import java.time.Instant;
import java.time.LocalDate;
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

/**
 * Alerts and their per-user read state. Every reader query takes the reader's {@link AlertAudience} parameters:
 * permissions held for all employees, permissions held for the supervised teams and those teams' members, global
 * permissions held (compliance alerts), the reader's own employee record (never shown) and user ID. Empty collections
 * carry placeholders. Personal alerts (no employee) reach their recipient whatever they may review.
 */
interface AdminAlertRepository extends JpaRepository<AdminAlert, UUID> {

    String VISIBLE = """
            (((a.permission in :allPermissions
                    or (a.permission in :teamPermissions and a.employeeId in :supervised))
                and a.employeeId <> :selfEmployeeId
                and (a.recipientUserId is null or a.recipientUserId = :userId))
             or (a.globalPermission in :globalPermissions
                and (a.employeeId is null or a.employeeId <> :selfEmployeeId))
             or (a.employeeId is null and a.globalPermission is null and a.recipientUserId = :userId))""";

    String UNREAD = "not exists (select r.alertId from AdminAlertRead r where r.alertId = a.id and r.userId = :userId)";

    @Query("select a from AdminAlert a where " + VISIBLE + """
             and (:category is null or a.category = :category)
             and (:includeResolved = true or a.resolvedAt is null)
             and (:unreadOnly = false or\s""" + UNREAD + ")")
    Page<AdminAlert> search(@Param("allPermissions") Collection<ScopedPermission> allPermissions,
                            @Param("teamPermissions") Collection<ScopedPermission> teamPermissions,
                            @Param("supervised") Collection<UUID> supervised,
                            @Param("globalPermissions") Collection<GlobalPermission> globalPermissions,
                            @Param("selfEmployeeId") UUID selfEmployeeId,
                            @Param("userId") UUID userId,
                            @Param("category") @Nullable AlertCategory category,
                            @Param("includeResolved") boolean includeResolved,
                            @Param("unreadOnly") boolean unreadOnly,
                            Pageable pageable);

    @Query("select a from AdminAlert a where a.id = :id and " + VISIBLE)
    Optional<AdminAlert> findVisible(@Param("id") UUID id,
                                     @Param("allPermissions") Collection<ScopedPermission> allPermissions,
                                     @Param("teamPermissions") Collection<ScopedPermission> teamPermissions,
                                     @Param("supervised") Collection<UUID> supervised,
                                     @Param("globalPermissions") Collection<GlobalPermission> globalPermissions,
                                     @Param("selfEmployeeId") UUID selfEmployeeId,
                                     @Param("userId") UUID userId);

    @Query("select count(a) from AdminAlert a where " + VISIBLE + " and a.resolvedAt is null and " + UNREAD)
    long countUnread(@Param("allPermissions") Collection<ScopedPermission> allPermissions,
                     @Param("teamPermissions") Collection<ScopedPermission> teamPermissions,
                     @Param("supervised") Collection<UUID> supervised,
                     @Param("globalPermissions") Collection<GlobalPermission> globalPermissions,
                     @Param("selfEmployeeId") UUID selfEmployeeId,
                     @Param("userId") UUID userId);

    @Query("select a.id from AdminAlert a where " + VISIBLE
            + " and (:category is null or a.category = :category) and " + UNREAD)
    List<UUID> findUnreadIds(@Param("allPermissions") Collection<ScopedPermission> allPermissions,
                             @Param("teamPermissions") Collection<ScopedPermission> teamPermissions,
                             @Param("supervised") Collection<UUID> supervised,
                             @Param("globalPermissions") Collection<GlobalPermission> globalPermissions,
                             @Param("selfEmployeeId") UUID selfEmployeeId,
                             @Param("userId") UUID userId,
                             @Param("category") @Nullable AlertCategory category);

    @Query("select r from AdminAlertRead r where r.userId = :userId and r.alertId in :alertIds")
    List<AdminAlertRead> findReads(@Param("userId") UUID userId, @Param("alertIds") Collection<UUID> alertIds);

    @Modifying
    @Query(value = """
            insert into admin_alert_reads (alert_id, user_id, read_at)
            select a.id, :userId, :now from admin_alerts a where a.id in (:alertIds)
            on conflict do nothing""", nativeQuery = true)
    int markRead(@Param("alertIds") Collection<UUID> alertIds, @Param("userId") UUID userId,
                 @Param("now") Instant now);

    @Modifying
    @Query(value = "delete from admin_alert_reads where alert_id = :alertId and user_id = :userId", nativeQuery = true)
    int markUnread(@Param("alertId") UUID alertId, @Param("userId") UUID userId);

    /** Adds an alert unless the same matter already has an open one. True when it was added. */
    @Modifying
    @Query(value = """
            insert into admin_alerts (id, type, category, permission, employee_id, recipient_user_id, params,
                                      target_type, target_id, target_date, source_key, created_at)
            values (uuidv7(), :type, :category, :permission, :employeeId, :recipientUserId, cast(:params as jsonb),
                    :targetType, :targetId, :targetDate, :sourceKey, :now)
            on conflict (source_key) where resolved_at is null do nothing""", nativeQuery = true)
    int insertIfAbsent(@Param("type") String type, @Param("category") String category,
                       @Param("permission") @Nullable String permission, @Param("employeeId") @Nullable UUID employeeId,
                       @Param("recipientUserId") @Nullable UUID recipientUserId, @Param("params") String params,
                       @Param("targetType") String targetType, @Param("targetId") @Nullable UUID targetId,
                       @Param("targetDate") @Nullable LocalDate targetDate, @Param("sourceKey") String sourceKey,
                       @Param("now") Instant now);

    /** Adds a compliance alert for holders of a global permission unless the matter already has an open one. */
    @Modifying
    @Query(value = """
            insert into admin_alerts (id, type, category, global_permission, employee_id, params, target_type,
                                      target_id, target_date, source_key, created_at)
            values (uuidv7(), :type, :category, :globalPermission, :employeeId, cast(:params as jsonb), :targetType,
                    :targetId, :targetDate, :sourceKey, :now)
            on conflict (source_key) where resolved_at is null do nothing""", nativeQuery = true)
    int insertGlobalIfAbsent(@Param("type") String type, @Param("category") String category,
                             @Param("globalPermission") String globalPermission,
                             @Param("employeeId") @Nullable UUID employeeId, @Param("params") String params,
                             @Param("targetType") String targetType, @Param("targetId") @Nullable UUID targetId,
                             @Param("targetDate") @Nullable LocalDate targetDate, @Param("sourceKey") String sourceKey,
                             @Param("now") Instant now);

    @Modifying
    @Query("update AdminAlert a set a.resolvedAt = :now where a.sourceKey = :sourceKey and a.resolvedAt is null")
    int resolveSource(@Param("sourceKey") String sourceKey, @Param("now") Instant now);

    @Modifying
    @Query("""
            update AdminAlert a set a.resolvedAt = :now
            where a.targetType = :targetType and a.targetId = :targetId and a.resolvedAt is null""")
    int resolveTarget(@Param("targetType") AlertTargetType targetType, @Param("targetId") UUID targetId,
                      @Param("now") Instant now);

    @Modifying
    @Query("""
            update AdminAlert a set a.resolvedAt = :now
            where a.type = :type and a.employeeId = :employeeId and a.targetDate = :date and a.resolvedAt is null""")
    int resolveDay(@Param("type") AlertType type, @Param("employeeId") UUID employeeId,
                   @Param("date") LocalDate date, @Param("now") Instant now);

    @Modifying
    @Query("""
            update AdminAlert a set a.resolvedAt = :now
            where a.type in :types and a.employeeId = :employeeId and a.resolvedAt is null""")
    int resolveOfEmployee(@Param("types") Collection<AlertType> types, @Param("employeeId") UUID employeeId,
                          @Param("now") Instant now);

    @Modifying
    @Query("delete from AdminAlert a where a.createdAt < :cutoff")
    int deleteCreatedBefore(@Param("cutoff") Instant cutoff);
}
