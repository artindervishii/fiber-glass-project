package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.notifications.api.AnnouncementRecipientResponse;
import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import com.fiberglassaa.notifications.api.AnnouncementReminderResponse;
import com.fiberglassaa.notifications.api.AnnouncementResponse;
import com.fiberglassaa.notifications.api.CreateAnnouncementRequest;
import com.fiberglassaa.notifications.api.PublishedAnnouncementResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Announcements", description = "Company announcements and team updates. Publishing requires announcements.publish.")
public class AnnouncementController {

    private final AnnouncementService announcements;

    public AnnouncementController(AnnouncementService announcements) {
        this.announcements = announcements;
    }

    @PostMapping("/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Publish an announcement", description = "Creates a notification for every recipient and "
            + "sends a push with a generic heading and the title, which can appear on lock screens. The body is shown "
            + "only inside the app.")
    public AnnouncementResponse publishAnnouncement(@Valid @RequestBody CreateAnnouncementRequest request) {
        return announcements.publish(request);
    }

    @GetMapping("/announcements")
    @Operation(summary = "List published announcements",
            description = "History for publishers (announcements.publish), newest first. Sort: publishedAt.")
    public PageResponse<PublishedAnnouncementResponse> listAnnouncements(@ParameterObject Pageable pageable) {
        return announcements.history(pageable);
    }

    @GetMapping("/announcements/{announcementId}")
    @Operation(summary = "Get a published announcement with its recipient and read counts",
            description = "Requires announcements.publish.")
    public PublishedAnnouncementResponse getAnnouncement(@PathVariable UUID announcementId) {
        return announcements.getPublished(announcementId);
    }

    @GetMapping("/announcements/{announcementId}/recipients")
    @Operation(summary = "Delivery and read status per recipient",
            description = "WAITING: the app has not been in contact since publishing (lastAppContactAt shows when it "
                    + "was, if known). DELIVERED: it has, but the notification is unread. READ, CONFIRMED. Filter by "
                    + "status (repeatable) and the recipient's current team. Sort: team (default, then name), name, "
                    + "status. Requires announcements.publish.")
    public PageResponse<AnnouncementRecipientResponse> listRecipients(
            @PathVariable UUID announcementId,
            @RequestParam(required = false) @Nullable Set<AnnouncementRecipientStatus> status,
            @RequestParam(required = false) @Nullable UUID teamId,
            @ParameterObject Pageable pageable) {
        return announcements.recipients(announcementId, status, teamId, pageable);
    }

    @PostMapping("/announcements/{announcementId}/reminders")
    @Operation(summary = "Send a reminder",
            description = "Pushes the announcement again (generic heading and title) to active recipients who have not "
                    + "read it, or not confirmed it when confirmation was requested. Nothing new appears in their "
                    + "notification list. Requires announcements.publish.")
    public AnnouncementReminderResponse sendReminder(@PathVariable UUID announcementId) {
        return announcements.remind(announcementId);
    }

    @PostMapping("/me/announcements/{announcementId}/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Confirm that I have read an announcement",
            description = "Only for announcements with confirmationRequested; CONFLICT otherwise. Also marks its "
                    + "notification as read. Confirming again keeps the first time.")
    public void confirmMyAnnouncement(@PathVariable UUID announcementId) {
        announcements.confirm(announcementId);
    }

    @GetMapping("/me/announcements/{announcementId}")
    @Operation(summary = "Get an announcement I received", description = "Target of ANNOUNCEMENT and TEAM_UPDATE notifications.")
    public AnnouncementResponse getMyAnnouncement(@PathVariable UUID announcementId) {
        return announcements.getMine(announcementId);
    }
}
