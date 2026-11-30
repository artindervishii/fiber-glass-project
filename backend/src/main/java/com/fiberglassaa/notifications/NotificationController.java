package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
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

    @GetMapping("/notifications")
    @Operation(summary = "List my notifications", description = "Newest first.")
    public PageResponse<NotificationResponse> listMyNotifications(
            @RequestParam(required = false) @Nullable Boolean unreadOnly,
            @ParameterObject Pageable pageable) {
        throw ApiException.notImplemented();
    }

    @GetMapping("/notifications/unread-count")
    @Operation(summary = "Count my unread notifications")
    public UnreadCountResponse getMyUnreadNotificationCount() {
        throw ApiException.notImplemented();
    }

    @GetMapping("/notifications/{notificationId}")
    @Operation(summary = "Get one of my notifications")
    public NotificationResponse getMyNotification(@PathVariable UUID notificationId) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/notifications/{notificationId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark a notification as read")
    public void markMyNotificationRead(@PathVariable UUID notificationId) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/notifications/{notificationId}/unread")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark a notification as unread again (undo of mark as read)")
    public void markMyNotificationUnread(@PathVariable UUID notificationId) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark all my notifications as read")
    public void markAllMyNotificationsRead() {
        throw ApiException.notImplemented();
    }

    @PutMapping("/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Register or update this device for push notifications")
    public void registerMyDevice(@PathVariable @Size(max = 100) String deviceId,
                                 @Valid @RequestBody RegisterDeviceRequest request) {
        throw ApiException.notImplemented();
    }

    @DeleteMapping("/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Unregister this device (e.g. on logout)")
    public void unregisterMyDevice(@PathVariable @Size(max = 100) String deviceId) {
        throw ApiException.notImplemented();
    }
}
