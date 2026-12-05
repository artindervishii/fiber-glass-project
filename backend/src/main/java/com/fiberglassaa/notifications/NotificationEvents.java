package com.fiberglassaa.notifications;

import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.BriefingAssigned;
import com.fiberglassaa.common.events.BriefingReminderDue;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.QualificationExpiryDue;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.events.WeekClarificationRequested;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.PreferencesDirectory;
import com.fiberglassaa.leave.LeaveDirectory;
import com.fiberglassaa.leave.LeaveDirectory.LeaveRequestInfo;
import com.fiberglassaa.notifications.NotificationCenter.Draft;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.NotificationTarget;
import com.fiberglassaa.notifications.api.NotificationType;
import com.fiberglassaa.notifications.api.TargetScreen;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Turns domain events into notifications, each in its own transaction after the event's transaction
 * committed. Params hold only what the app needs for its localised text; push texts stay generic.
 */
@Component
class NotificationEvents {

    private static final Logger log = LoggerFactory.getLogger(NotificationEvents.class);

    private final NotificationCenter center;
    private final LeaveDirectory leave;
    private final EmployeeDirectory employees;
    private final AnnouncementRepository announcements;
    private final PushDeviceRepository devices;
    private final PreferencesDirectory preferences;
    private final Duration importantPinnedFor;

    NotificationEvents(NotificationCenter center, LeaveDirectory leave, EmployeeDirectory employees,
                       AnnouncementRepository announcements, PushDeviceRepository devices,
                       PreferencesDirectory preferences,
                       @Value("${app.announcements.important-pinned-for:24h}") Duration importantPinnedFor) {
        this.importantPinnedFor = importantPinnedFor;
        this.center = center;
        this.leave = leave;
        this.employees = employees;
        this.announcements = announcements;
        this.devices = devices;
        this.preferences = preferences;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void leaveDecided(LeaveRequestDecided event) {
        Optional<LeaveRequestInfo> found = leave.find(event.leaveRequestId());
        if (found.isEmpty()) {
            log.warn("Leave decision for an unknown request {}", event.leaveRequestId());
            return;
        }
        LeaveRequestInfo request = found.get();
        Map<String, String> params = new LinkedHashMap<>();
        params.put("leaveType", request.type().name());
        params.put("startDate", request.startDate().toString());
        params.put("endDate", request.endDate().toString());
        params.put("workingDays", String.valueOf(request.workingDays()));
        putReviewerName(params, request.decidedByEmployeeId());
        boolean approved = event.decision() == Decision.APPROVED;
        center.deliver(List.of(new Draft(event.employeeId(),
                approved ? NotificationType.LEAVE_APPROVED : NotificationType.LEAVE_REJECTED, params, null, null,
                new NotificationTarget(TargetScreen.LEAVE_REQUEST, event.leaveRequestId(), null),
                "LEAVE:" + event.leaveRequestId() + ":" + event.decision(), PushKind.LEAVE_UPDATE)));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void correctionDecided(TimeCorrectionDecided event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("date", event.date().toString());
        putReviewerName(params, event.decidedByEmployeeId());
        boolean approved = event.decision() == Decision.APPROVED;
        center.deliver(List.of(new Draft(event.employeeId(),
                approved ? NotificationType.CORRECTION_APPROVED : NotificationType.CORRECTION_REJECTED, params, null,
                null, new NotificationTarget(TargetScreen.TIME_CORRECTION, event.correctionId(), null),
                "CORRECTION:" + event.correctionId() + ":" + event.decision(), PushKind.CORRECTION_UPDATE)));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void missedClockOut(MissedClockOutDetected event) {
        center.deliver(List.of(new Draft(event.employeeId(), NotificationType.MISSED_CLOCK_OUT,
                Map.of("date", event.date().toString()), null, null,
                new NotificationTarget(TargetScreen.DAY, null, event.date()),
                "MISSED_CLOCK_OUT:" + event.sessionId(), PushKind.MISSED_CLOCK_OUT)));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void syncProblem(AttendanceSyncProblem event) {
        if (event.eventIds().isEmpty()) {
            return;
        }
        center.deliver(List.of(new Draft(event.employeeId(), NotificationType.SYNC_PROBLEM,
                Map.of("count", String.valueOf(event.eventIds().size())), null, null,
                new NotificationTarget(TargetScreen.HOME, null, null),
                "SYNC:" + fingerprint(event.eventIds()), PushKind.SYNC_PROBLEM)));
    }

    /**
     * The supervisor's question appears in the app under a heading in the employee's language; the push only says
     * that there is a question.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void weekClarificationRequested(WeekClarificationRequested event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("weekStart", event.weekStart().toString());
        params.put("weekEnd", event.weekStart().plusDays(6).toString());
        if (event.reviewerUserId() != null) {
            String name = employees.actorNames(List.of(event.reviewerUserId())).get(event.reviewerUserId());
            if (name != null) {
                params.put("reviewerName", name);
            }
        }
        String heading = PushKind.WEEK_REVIEW.text(preferences.language(event.employeeId())).title();
        center.deliver(List.of(new Draft(event.employeeId(), NotificationType.WEEK_CLARIFICATION_REQUESTED, params,
                heading, event.message(), new NotificationTarget(TargetScreen.DAY, null, event.weekStart()),
                "WEEK_CLARIFICATION:" + event.questionId(), PushKind.WEEK_REVIEW)));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void announcementPublished(AnnouncementPublished event) {
        Optional<Announcement> found = announcements.findById(event.announcementId());
        if (found.isEmpty()) {
            log.warn("Unknown announcement {}", event.announcementId());
            return;
        }
        Announcement announcement = found.get();
        boolean team = announcement.getAudience() == AnnouncementAudience.TEAMS;
        // Announcements carry their own title and body; event details are on the announcement itself.
        Map<String, String> params = Map.of();
        NotificationTarget target = new NotificationTarget(TargetScreen.ANNOUNCEMENT, announcement.getId(), null);
        AnnouncementPriority priority = announcement.getPriority();
        Instant publishedAt = announcement.getPublishedAt();
        if (publishedAt == null) {
            log.warn("Announcement {} has not been sent", event.announcementId());
            return;
        }
        Instant pinnedUntil = priority == AnnouncementPriority.IMPORTANT ? publishedAt.plus(importantPinnedFor) : null;
        List<Draft> drafts = announcements.findRecipientIds(announcement.getId()).stream()
                .map(recipient -> new Draft(recipient, team ? NotificationType.TEAM_UPDATE : NotificationType.ANNOUNCEMENT,
                        params, announcement.getTitle(), announcement.getBody(), target,
                        "ANNOUNCEMENT:" + announcement.getId(), team ? PushKind.TEAM_UPDATE : PushKind.ANNOUNCEMENT,
                        priority, pinnedUntil))
                .toList();
        center.deliver(drafts);
    }

    /** Each new recipient of a safety briefing is told once; the push says only that there is one to confirm. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void briefingAssigned(BriefingAssigned event) {
        center.deliver(briefingDrafts(event.briefingId(), event.title(), event.dueOn(), event.employeeIds(),
                NotificationType.BRIEFING_ASSIGNED, "BRIEFING:" + event.briefingId()));
    }

    /** A reminder to confirm a safety briefing, once per employee and occasion. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void briefingReminder(BriefingReminderDue event) {
        center.deliver(briefingDrafts(event.briefingId(), event.title(), event.dueOn(), event.employeeIds(),
                NotificationType.BRIEFING_REMINDER, "BRIEFING_REMINDER:" + event.briefingId() + ":" + event.occasion()));
    }

    /**
     * A qualification of the employee is expiring or expired: told once per record and state. The push says only
     * that a qualification needs attention; the app opens the qualification list.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void qualificationExpiry(QualificationExpiryDue event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("qualificationId", event.qualificationId().toString());
        params.put("typeName", event.typeName());
        params.put("expiresOn", event.expiresOn().toString());
        NotificationType type = event.expired()
                ? NotificationType.QUALIFICATION_EXPIRED : NotificationType.QUALIFICATION_EXPIRING;
        NotificationTarget target = new NotificationTarget(TargetScreen.QUALIFICATIONS, null, null);
        center.deliver(List.of(new Draft(event.employeeId(), type, params, null, null, target,
                type + ":" + event.qualificationId() + ":" + event.expiresOn(), PushKind.QUALIFICATION)));
    }

    private static List<Draft> briefingDrafts(UUID briefingId, String title, LocalDate dueOn, List<UUID> employeeIds,
                                              NotificationType type, String sourceKey) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("briefingId", briefingId.toString());
        params.put("title", title);
        params.put("dueOn", dueOn.toString());
        NotificationTarget target = new NotificationTarget(TargetScreen.BRIEFING, briefingId, null);
        return employeeIds.stream()
                .map(employeeId -> new Draft(employeeId, type, params, null, null, target, sourceKey,
                        PushKind.SAFETY_BRIEFING))
                .toList();
    }

    /**
     * A disabled account receives no pushes: all of the user's registrations go, inside the transaction that
     * revokes the sessions. After a password reset the registrations stay (the employee signs in again on the
     * same phones).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void sessionsRevoked(UserSessionsRevoked event) {
        if (event.reason() != SessionRevocationReason.ACCOUNT_DISABLED) {
            return;
        }
        int removed = devices.deleteAllOfUser(event.userId());
        if (removed > 0) {
            log.info("Removed {} push registrations of disabled user {}", removed, event.userId());
        }
    }

    /** Logging out on a device ends its push registration for that user (the next user registers anew). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deviceSignedOut(DeviceSignedOut event) {
        devices.deleteByUserAndDevice(event.userId(), event.deviceId());
    }

    /** {@code reviewerName} when the reviewer has an employee record; left out otherwise. */
    private void putReviewerName(Map<String, String> params, @Nullable UUID reviewerEmployeeId) {
        if (reviewerEmployeeId != null) {
            employees.find(reviewerEmployeeId).map(EmployeeInfo::displayName)
                    .ifPresent(name -> params.put("reviewerName", name));
        }
    }

    private static String fingerprint(List<UUID> eventIds) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            eventIds.stream().map(UUID::toString).sorted()
                    .forEach(id -> digest.update(id.getBytes(StandardCharsets.US_ASCII)));
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }
}
