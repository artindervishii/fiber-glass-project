package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.notifications.api.AlertCategory;
import com.fiberglassaa.notifications.api.AlertResponse;
import com.fiberglassaa.notifications.api.UnreadCountResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/alerts")
@Tag(name = "Alerts", description = "The dashboard notification center: alerts for reviewers about requests, attendance "
        + "and sync problems of employees in their scope. Each user sees only their own alerts.")
public class AlertController {

    private final AlertService alerts;

    AlertController(AlertService alerts) {
        this.alerts = alerts;
    }

    @GetMapping
    @Operation(summary = "List my alerts", description = "Newest first. Sort: createdAt.")
    public PageResponse<AlertResponse> listMyAlerts(
            @RequestParam(required = false) @Nullable AlertCategory category,
            @RequestParam(required = false) @Nullable Boolean unreadOnly,
            @Parameter(description = "false: only alerts whose matter is still open.")
            @RequestParam(required = false) @Nullable Boolean includeResolved,
            @ParameterObject Pageable pageable) {
        return alerts.list(category, unreadOnly, includeResolved, pageable);
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Count my unread alerts", description = "Resolved alerts are not counted.")
    public UnreadCountResponse getMyUnreadAlertCount() {
        return alerts.unreadCount();
    }

    @PostMapping("/{alertId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark an alert as read")
    public void markMyAlertRead(@PathVariable UUID alertId) {
        alerts.markRead(alertId);
    }

    @PostMapping("/{alertId}/unread")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark an alert as unread again")
    public void markMyAlertUnread(@PathVariable UUID alertId) {
        alerts.markUnread(alertId);
    }

    @PostMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Mark all my alerts as read", description = "Optionally only one category.")
    public void markAllMyAlertsRead(@RequestParam(required = false) @Nullable AlertCategory category) {
        alerts.markAllRead(category);
    }
}
