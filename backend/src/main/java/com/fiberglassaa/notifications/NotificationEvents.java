package com.fiberglassaa.notifications;

import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.DailyLimitReached;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.leave.LeaveDirectory;
import com.fiberglassaa.leave.LeaveDirectory.LeaveRequestInfo;
import com.fiberglassaa.notifications.NotificationCenter.Draft;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.NotificationTarget;
import com.fiberglassaa.notifications.api.NotificationType;
import com.fiberglassaa.notifications.api.TargetScreen;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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

    NotificationEvents(NotificationCenter center, LeaveDirectory leave, EmployeeDirectory employees,
                       AnnouncementRepository announcements, PushDeviceRepository devices) {
        this.center = center;
        this.leave = leave;
        this.employees = employees;
        this.announcements = announcements;
        this.devices = devices;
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
        if (request.decidedByEmployeeId() != null) {
            employees.find(request.decidedByEmployeeId()).map(EmployeeInfo::displayName)
                    .ifPresent(name -> params.put("decidedByName", name));
        }
        boolean approved = event.decision() == Decision.APPROVED;
        center.deliver(List.of(new Draft(event.employeeId(),
                approved ? NotificationType.LEAVE_APPROVED : NotificationType.LEAVE_REJECTED, params, null, null,
                new NotificationTarget(TargetScreen.LEAVE_REQUEST, event.leaveRequestId(), null),
                "LEAVE:" + event.leaveRequestId() + ":" + event.decision(), PushKind.LEAVE_UPDATE)));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void correctionDecided(TimeCorrectionDecided event) {
        boolean approved = event.decision() == Decision.APPROVED;
        center.deliver(List.of(new Draft(event.employeeId(),
                approved ? NotificationType.CORRECTION_APPROVED : NotificationType.CORRECTION_REJECTED, Map.of(), null,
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

    /** The "Still working?" check has no entry in the notification centre: it is a push only. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void dailyLimitReached(DailyLimitReached event) {
        center.pushOnly(event.employeeId(), PushKind.DAILY_LIMIT, new NotificationTarget(TargetScreen.HOME, null, null));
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
        Map<String, String> params = new LinkedHashMap<>();
        if (announcement.getEventStartsAt() != null) {
            params.put("eventStartsAt", announcement.getEventStartsAt().toString());
        }
        if (announcement.getEventEndsAt() != null) {
            params.put("eventEndsAt", announcement.getEventEndsAt().toString());
        }
        if (announcement.getLocationName() != null) {
            params.put("locationName", announcement.getLocationName());
        }
        NotificationTarget target = new NotificationTarget(TargetScreen.ANNOUNCEMENT, announcement.getId(), null);
        List<Draft> drafts = announcements.findRecipientIds(announcement.getId()).stream()
                .map(recipient -> new Draft(recipient, team ? NotificationType.TEAM_UPDATE : NotificationType.ANNOUNCEMENT,
                        params, announcement.getTitle(), announcement.getBody(), target,
                        "ANNOUNCEMENT:" + announcement.getId(), team ? PushKind.TEAM_UPDATE : PushKind.ANNOUNCEMENT))
                .toList();
        center.deliver(drafts);
    }

    /**
     * A disabled account or a password reset ends every session of the user, so none of their devices is
     * signed in any more: their push registrations go too (the app registers again after the next login).
     * Runs inside the transaction that revokes the sessions.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void sessionsRevoked(UserSessionsRevoked event) {
        int removed = devices.deleteAllOfUser(event.userId());
        if (removed > 0) {
            log.info("Removed {} push registrations of user {} ({})", removed, event.userId(), event.reason());
        }
    }

    /** Logging out on a device ends its push registration for that user (the next user registers anew). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void deviceSignedOut(DeviceSignedOut event) {
        devices.deleteByUserAndDevice(event.userId(), event.deviceId());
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
