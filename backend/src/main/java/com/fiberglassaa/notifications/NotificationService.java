package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.NotificationResponse;
import com.fiberglassaa.notifications.api.NotificationTarget;
import com.fiberglassaa.notifications.api.RegisterDeviceRequest;
import com.fiberglassaa.notifications.api.UnreadCountResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** The caller's own notification centre and push devices. Nobody ever sees another employee's notifications. */
@Service
public class NotificationService {

    private static final Set<String> SORTABLE = Set.of("createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "createdAt");
    private static final Pattern EXPO_TOKEN = Pattern.compile("^Expo(nent)?PushToken\\[[A-Za-z0-9_-]{10,200}]$");
    private static final Pattern DEVICE_ID = Pattern.compile("^[A-Za-z0-9._:-]{1,100}$");

    private final NotificationRepository notifications;
    private final PushDeviceRepository devices;
    private final AccessScope accessScope;
    private final JsonMapper json;
    private final Clock clock;

    public NotificationService(NotificationRepository notifications, PushDeviceRepository devices,
                               AccessScope accessScope, JsonMapper json, Clock clock) {
        this.notifications = notifications;
        this.devices = devices;
        this.accessScope = accessScope;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> list(@Nullable Boolean unreadOnly, @Nullable AnnouncementPriority priority,
                                                   @Nullable Boolean pinned, Pageable pageable) {
        UUID me = accessScope.currentEmployeeId();
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        Page<Notification> result = notifications.findMine(me, Boolean.TRUE.equals(unreadOnly), priority,
                Boolean.TRUE.equals(pinned), clock.instant(), page);
        return PageResponse.of(result, this::toResponse);
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse unreadCount() {
        return new UnreadCountResponse(notifications.countByEmployeeIdAndReadAtIsNull(accessScope.currentEmployeeId()));
    }

    @Transactional(readOnly = true)
    public NotificationResponse get(UUID notificationId) {
        return toResponse(loadOwn(notificationId));
    }

    @Transactional
    public void markRead(UUID notificationId) {
        loadOwn(notificationId).markRead(clock.instant());
    }

    @Transactional
    public void markUnread(UUID notificationId) {
        loadOwn(notificationId).markUnread();
    }

    @Transactional
    public void markAllRead() {
        notifications.markAllRead(accessScope.currentEmployeeId(), clock.instant());
    }

    /**
     * Registers or updates the caller's device. A device belongs to one user: if it was registered by someone
     * else, the registration moves to the caller. A push token is kept on one device only. Without a token the
     * registration exists but receives no pushes.
     */
    @Transactional
    public void registerDevice(String deviceId, RegisterDeviceRequest request) {
        UUID employeeId = accessScope.currentEmployeeId();
        UUID userId = accessScope.currentUserId();
        String id = requireDeviceId(deviceId);
        String token = request.pushToken() == null || request.pushToken().isBlank() ? null : request.pushToken().strip();
        if (token != null && !EXPO_TOKEN.matcher(token).matches()) {
            throw ApiException.invalidField("pushToken", FieldErrorCode.INVALID_FORMAT);
        }
        Instant now = clock.instant();
        if (token != null) {
            devices.deleteOtherRegistrationsOfToken(token, id);
        }
        PushDevice device = devices.findByDeviceId(id).orElseGet(() -> new PushDevice(userId, employeeId, id, now));
        device.update(userId, employeeId, request.platform(), token, request.appVersion().strip(), now);
        devices.save(device);
    }

    /**
     * Removes the caller's registration of the device (e.g. at logout). Nothing happens for unknown devices or
     * devices registered by someone else.
     */
    @Transactional
    public void unregisterDevice(String deviceId) {
        devices.deleteByUserAndDevice(accessScope.currentUserId(), requireDeviceId(deviceId));
    }

    private Notification loadOwn(UUID notificationId) {
        return notifications.findByIdAndEmployeeId(notificationId, accessScope.currentEmployeeId())
                .orElseThrow(() -> ApiException.notFound("Notification not found."));
    }

    private static String requireDeviceId(String deviceId) {
        if (!DEVICE_ID.matcher(deviceId).matches()) {
            throw ApiException.invalidField("deviceId", FieldErrorCode.INVALID_FORMAT);
        }
        return deviceId;
    }

    private NotificationResponse toResponse(Notification notification) {
        Map<String, String> params = json.readValue(notification.getParams(), new TypeReference<Map<String, String>>() { });
        return new NotificationResponse(notification.getId(), notification.getType(), params, notification.getTitle(),
                notification.getBody(), notification.getCreatedAt(), notification.getReadAt(),
                new NotificationTarget(notification.getTargetScreen(), notification.getTargetId(),
                        notification.getTargetDate()), notification.getPriority(), notification.getPinnedUntil());
    }
}
