package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.NotificationResponse;
import com.fiberglassaa.notifications.api.RegisterDeviceRequest;
import com.fiberglassaa.notifications.api.UnreadCountResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me")
@Tag(name = "Notifications", description = "Notification center and push device registration.")
public class NotificationController {

    private final NotificationService notifications;

    public NotificationController(NotificationService notifications) {
        this.notifications = notifications;
    }

    @GetMapping("/notifications")
    @Operation(summary = "List my notifications", description = "Newest first. Filters: unreadOnly; priority "
            + "(announcements of that priority, e.g. unread URGENT ones for Home); pinned=true (IMPORTANT announcements "
            + "still within pinnedUntil).")
    public PageResponse<NotificationResponse> listMyNotifications(
            @RequestParam(required = false) @Nullable Boolean unreadOnly,
            @RequestParam(required = false) @Nullable AnnouncementPriority priority,
            @RequestParam(required = false) @Nullable Boolean pinned,
            @ParameterObject Pageable pageable) {
        return notifications.list(unreadOnly, priority, pinned, pageable);
    }

    @GetMapping("/notifications/unread-count")
    @Operation(summary = "Count my unread notifications")
    public UnreadCountResponse getMyUnreadNotificationCount() {
        return notifications.unreadCount();
    }

    @GetMapping("/notifications/{notificationId}")
    @Operation(summary = "Get one of my notifications")
    public NotificationResponse getMyNotification(@PathVariable UUID notificationId) {
        return notifications.get(notificationId);
    }

    @PostMapping("/notifications/{notificationId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark a notification as read")
    public void markMyNotificationRead(@PathVariable UUID notificationId) {
        notifications.markRead(notificationId);
    }

    @PostMapping("/notifications/{notificationId}/unread")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark a notification as unread again (undo of mark as read)")
    public void markMyNotificationUnread(@PathVariable UUID notificationId) {
        notifications.markUnread(notificationId);
    }

    @PostMapping("/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark all my notifications as read")
    public void markAllMyNotificationsRead() {
        notifications.markAllRead();
    }

    @PutMapping("/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Register or update this device for push notifications")
    public void registerMyDevice(@PathVariable @Size(max = 100) String deviceId,
                                 @Valid @RequestBody RegisterDeviceRequest request) {
        notifications.registerDevice(deviceId, request);
    }

    @DeleteMapping("/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Unregister this device (e.g. on logout)")
    public void unregisterMyDevice(@PathVariable @Size(max = 100) String deviceId) {
        notifications.unregisterDevice(deviceId);
    }
}
