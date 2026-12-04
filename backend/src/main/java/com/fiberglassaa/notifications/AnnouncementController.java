package com.fiberglassaa.notifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.notifications.AnnouncementService.HistoryQuery;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementAudiencePreview;
import com.fiberglassaa.notifications.api.AnnouncementAudienceRequest;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.AnnouncementRecipientResponse;
import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import com.fiberglassaa.notifications.api.AnnouncementReminderResponse;
import com.fiberglassaa.notifications.api.AnnouncementResponse;
import com.fiberglassaa.notifications.api.AnnouncementStatus;
import com.fiberglassaa.notifications.api.CreateAnnouncementRequest;
import com.fiberglassaa.notifications.api.PublishedAnnouncementResponse;
import com.fiberglassaa.notifications.api.UpdateAnnouncementRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.Set;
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
@RequestMapping(ApiPaths.V1)
@Tag(name = "Announcements", description = "Company announcements and team updates. Writing, scheduling and the history "
        + "require announcements.publish. Publishers reach whom they may see: with employees.read.all everybody, with "
        + "employees.read.team the teams they supervise and their members (FORBIDDEN otherwise).")
public class AnnouncementController {

    private final AnnouncementService announcements;

    public AnnouncementController(AnnouncementService announcements) {
        this.announcements = announcements;
    }

    @PostMapping("/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Send, schedule or save an announcement as a draft",
            description = "status SENT (default) sends it now: a notification for every recipient and, by priority, a "
                    + "push with a generic heading and the title, which can appear on lock screens. The body is shown "
                    + "only inside the app. SCHEDULED sends it at scheduledFor; DRAFT only saves it.")
    public PublishedAnnouncementResponse publishAnnouncement(@Valid @RequestBody CreateAnnouncementRequest request) {
        return announcements.create(request);
    }

    @GetMapping("/announcements")
    @Operation(summary = "List announcements",
            description = "Sent, scheduled and draft announcements, newest first by the time they are listed with: "
                    + "sent, scheduled for, or last saved. Filters: status (repeatable; the tabs: SENT and SCHEDULED, "
                    + "SCHEDULED, DRAFT, with totalItems as the count), audience, teamId (announcements to that "
                    + "team), priority, from/to (days in the company time zone, inclusive) and search (title or "
                    + "text). Sort: publishedAt (that time).")
    public PageResponse<PublishedAnnouncementResponse> listAnnouncements(
            @RequestParam(required = false) @Nullable Set<AnnouncementStatus> status,
            @RequestParam(required = false) @Nullable AnnouncementAudience audience,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable AnnouncementPriority priority,
            @RequestParam(required = false) @Nullable LocalDate from,
            @RequestParam(required = false) @Nullable LocalDate to,
            @RequestParam(required = false) @Nullable @Size(max = 100) String search,
            @ParameterObject Pageable pageable) {
        return announcements.history(new HistoryQuery(status, audience, teamId, priority, from, to, search), pageable);
    }

    @GetMapping("/announcements/{announcementId}")
    @Operation(summary = "Get an announcement with its recipient and read counts",
            description = "Any status. Requires announcements.publish.")
    public PublishedAnnouncementResponse getAnnouncement(@PathVariable UUID announcementId) {
        return announcements.getPublished(announcementId);
    }

    @PutMapping("/announcements/{announcementId}")
    @Operation(summary = "Edit a draft or scheduled announcement",
            description = "Also turns it into a draft, (re)schedules or sends it (status). CONFLICT once it was sent "
                    + "or when version is outdated.")
    public PublishedAnnouncementResponse updateAnnouncement(@PathVariable UUID announcementId,
                                                            @Valid @RequestBody UpdateAnnouncementRequest request) {
        return announcements.update(announcementId, request);
    }

    @PostMapping("/announcements/{announcementId}/cancel")
    @Operation(summary = "Cancel a scheduled announcement",
            description = "It goes back to the drafts. CONFLICT unless it is scheduled (e.g. it was just sent).")
    public PublishedAnnouncementResponse cancelAnnouncement(@PathVariable UUID announcementId) {
        return announcements.cancel(announcementId);
    }

    @DeleteMapping("/announcements/{announcementId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a draft or scheduled announcement", description = "CONFLICT once it was sent.")
    public void deleteAnnouncement(@PathVariable UUID announcementId) {
        announcements.delete(announcementId);
    }

    @PostMapping("/announcements/audience-preview")
    @Operation(summary = "Preview an audience",
            description = "Counts for \"24 employees · 23 devices reachable · 1 last seen yesterday\" while writing: "
                    + "recipients if it were sent now, those with a phone registered for push, and those whose app has "
                    + "not been in contact today. Teams or employees may still be missing (zero).")
    public AnnouncementAudiencePreview previewAnnouncementAudience(
            @Valid @RequestBody AnnouncementAudienceRequest request) {
        return announcements.previewAudience(request);
    }

    @GetMapping("/announcements/{announcementId}/recipients")
    @Operation(summary = "Delivery and read status per recipient",
            description = "WAITING: the app has not been in contact since publishing (lastAppContactAt shows when it "
                    + "was, if known). DELIVERED: it has, but the notification is unread. READ, CONFIRMED. Filter by "
                    + "status (repeatable) and the recipient's current team. Sort: team (default, then name), name, "
                    + "status. Empty before it is sent. Requires announcements.publish.")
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
                    + "read it, or not confirmed it when confirmation was requested; with sound only when it is URGENT. "
                    + "Nothing new appears in their notification list. CONFLICT before it is sent. Requires "
                    + "announcements.publish.")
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
