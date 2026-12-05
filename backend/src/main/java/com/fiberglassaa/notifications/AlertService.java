package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.notifications.api.AlertCategory;
import com.fiberglassaa.notifications.api.AlertResponse;
import com.fiberglassaa.notifications.api.AlertTarget;
import com.fiberglassaa.notifications.api.UnreadCountResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The dashboard notification center of the signed-in user. Visibility follows the reader's current permission
 * scope (see {@link AlertAudience}); alerts the reader may not see answer NOT_FOUND.
 */
@Service
class AlertService {

    /** Permissions alerts are raised under: the review permissions of the dashboard's queues. */
    static final Set<ScopedPermission> ALERT_PERMISSIONS = EnumSet.of(ScopedPermission.LEAVE_APPROVE,
            ScopedPermission.CORRECTIONS_APPROVE, ScopedPermission.ATTENDANCE_RESOLVE,
            ScopedPermission.TIMESHEETS_APPROVE);
    /** Global permissions compliance alerts are raised under. */
    static final Set<GlobalPermission> GLOBAL_ALERT_PERMISSIONS = EnumSet.of(GlobalPermission.QUALIFICATIONS_MANAGE,
            GlobalPermission.BRIEFINGS_MANAGE, GlobalPermission.SITEREPORTS_READ);
    private static final UUID NO_ID = new UUID(0, 0);
    private static final int READ_BATCH = 500;
    private static final Set<String> SORTABLE = Set.of("createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "createdAt");

    private final AdminAlertRepository alerts;
    private final EmployeeDirectory employees;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final JsonMapper json;
    private final Clock clock;

    AlertService(AdminAlertRepository alerts, EmployeeDirectory employees, AccessScope accessScope,
                        CurrentUserProvider currentUser, JsonMapper json, Clock clock) {
        this.alerts = alerts;
        this.employees = employees;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<AlertResponse> list(@Nullable AlertCategory category, @Nullable Boolean unreadOnly,
                                            @Nullable Boolean includeResolved, Pageable pageable) {
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        AlertAudience audience = audience();
        Page<AdminAlert> result = alerts.search(audience.allPermissions(), audience.teamPermissions(),
                audience.supervised(), audience.globalPermissions(), audience.selfEmployeeId(), audience.userId(),
                category, !Boolean.FALSE.equals(includeResolved), Boolean.TRUE.equals(unreadOnly), page);
        return PageResponse.of(new PageImpl<>(toResponses(result.getContent(), audience.userId()), page,
                result.getTotalElements()));
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse unreadCount() {
        AlertAudience audience = audience();
        return new UnreadCountResponse(alerts.countUnread(audience.allPermissions(), audience.teamPermissions(),
                audience.supervised(), audience.globalPermissions(), audience.selfEmployeeId(), audience.userId()));
    }

    @Transactional
    public void markRead(UUID alertId) {
        AlertAudience audience = audience();
        AdminAlert alert = loadVisible(alertId, audience);
        alerts.markRead(List.of(alert.getId()), audience.userId(), clock.instant());
    }

    @Transactional
    public void markUnread(UUID alertId) {
        AlertAudience audience = audience();
        AdminAlert alert = loadVisible(alertId, audience);
        alerts.markUnread(alert.getId(), audience.userId());
    }

    @Transactional
    public void markAllRead(@Nullable AlertCategory category) {
        AlertAudience audience = audience();
        List<UUID> unread = alerts.findUnreadIds(audience.allPermissions(), audience.teamPermissions(),
                audience.supervised(), audience.globalPermissions(), audience.selfEmployeeId(), audience.userId(),
                category);
        Instant now = clock.instant();
        for (int from = 0; from < unread.size(); from += READ_BATCH) {
            alerts.markRead(unread.subList(from, Math.min(unread.size(), from + READ_BATCH)), audience.userId(), now);
        }
    }

    private AdminAlert loadVisible(UUID alertId, AlertAudience audience) {
        return alerts.findVisible(alertId, audience.allPermissions(), audience.teamPermissions(),
                        audience.supervised(), audience.globalPermissions(), audience.selfEmployeeId(),
                        audience.userId())
                .orElseThrow(() -> ApiException.notFound("Alert not found."));
    }

    private AlertAudience audience() {
        CurrentUser user = currentUser.current();
        Set<ScopedPermission> all = EnumSet.noneOf(ScopedPermission.class);
        Set<ScopedPermission> team = EnumSet.noneOf(ScopedPermission.class);
        Set<UUID> supervised = new HashSet<>();
        for (ScopedPermission permission : ALERT_PERMISSIONS) {
            Scope scope = accessScope.scopeOf(permission).orElse(null);
            if (scope == Scope.ALL) {
                all.add(permission);
            } else if (scope == Scope.TEAM && user.employeeId() != null) {
                team.add(permission);
                if (supervised.isEmpty()) {
                    supervised.addAll(accessScope.filterFor(permission).employeeIds());
                }
            }
        }
        Set<GlobalPermission> global = EnumSet.noneOf(GlobalPermission.class);
        for (GlobalPermission permission : GLOBAL_ALERT_PERMISSIONS) {
            if (accessScope.has(permission)) {
                global.add(permission);
            }
        }
        return new AlertAudience(placeholder(all), placeholder(team), supervised.isEmpty() ? Set.of(NO_ID) : supervised,
                global.isEmpty() ? EnumSet.of(GlobalPermission.ATTENDANCE_RECORD) : global,
                user.employeeId() == null ? NO_ID : user.employeeId(), user.userId());
    }

    /**
     * An IN list needs a value: no alert is raised under employees.read (or, for global permissions,
     * attendance.record), so it matches nothing.
     */
    private static Set<ScopedPermission> placeholder(Set<ScopedPermission> permissions) {
        return permissions.isEmpty() ? EnumSet.of(ScopedPermission.EMPLOYEES_READ) : permissions;
    }

    private List<AlertResponse> toResponses(List<AdminAlert> page, UUID userId) {
        if (page.isEmpty()) {
            return List.of();
        }
        Set<UUID> ids = page.stream().map(AdminAlert::getId).collect(Collectors.toSet());
        Map<UUID, Instant> readAt = alerts.findReads(userId, ids).stream()
                .collect(Collectors.toMap(AdminAlertRead::getAlertId, AdminAlertRead::getReadAt));
        Map<UUID, EmployeeRef> refs = employees.refs(page.stream().map(AdminAlert::getEmployeeId)
                .filter(Objects::nonNull).collect(Collectors.toSet()));
        return page.stream().map(alert -> new AlertResponse(alert.getId(), alert.getType(), alert.getCategory(),
                alert.getEmployeeId() == null ? null
                        : Objects.requireNonNull(refs.get(alert.getEmployeeId()), "employee of alert"),
                params(alert.getParams()),
                new AlertTarget(alert.getTargetType(), alert.getTargetId(), alert.getTargetDate()),
                alert.getCreatedAt(), readAt.get(alert.getId()), alert.getResolvedAt())).toList();
    }

    private Map<String, String> params(String stored) {
        return json.readValue(stored, new TypeReference<Map<String, String>>() { });
    }
}
