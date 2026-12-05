package com.fiberglassaa.notifications;

import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.BriefingAssigned;
import com.fiberglassaa.common.events.BriefingReminderDue;
import com.fiberglassaa.common.events.QualificationExpiryDue;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.events.WeekClarificationRequested;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Receives domain events after their transaction committed. A failure to notify is logged and never
 * reaches the request that caused the event (its change is already committed).
 */
@Component
class NotificationEventListener {

    private static final Logger log = LoggerFactory.getLogger(NotificationEventListener.class);

    private final NotificationEvents events;

    NotificationEventListener(NotificationEvents events) {
        this.events = events;
    }

    @TransactionalEventListener
    void on(LeaveRequestDecided event) {
        safely("LeaveRequestDecided", () -> events.leaveDecided(event));
    }

    @TransactionalEventListener
    void on(TimeCorrectionDecided event) {
        safely("TimeCorrectionDecided", () -> events.correctionDecided(event));
    }

    @TransactionalEventListener
    void on(MissedClockOutDetected event) {
        safely("MissedClockOutDetected", () -> events.missedClockOut(event));
    }

    @TransactionalEventListener
    void on(AttendanceSyncProblem event) {
        safely("AttendanceSyncProblem", () -> events.syncProblem(event));
    }

    @TransactionalEventListener
    void on(AnnouncementPublished event) {
        safely("AnnouncementPublished", () -> events.announcementPublished(event));
    }

    @TransactionalEventListener
    void on(WeekClarificationRequested event) {
        safely("WeekClarificationRequested", () -> events.weekClarificationRequested(event));
    }

    @TransactionalEventListener
    void on(BriefingAssigned event) {
        safely("BriefingAssigned", () -> events.briefingAssigned(event));
    }

    @TransactionalEventListener
    void on(BriefingReminderDue event) {
        safely("BriefingReminderDue", () -> events.briefingReminder(event));
    }

    @TransactionalEventListener
    void on(QualificationExpiryDue event) {
        safely("QualificationExpiryDue", () -> events.qualificationExpiry(event));
    }

    @TransactionalEventListener
    void on(DeviceSignedOut event) {
        safely("DeviceSignedOut", () -> events.deviceSignedOut(event));
    }

    /** Part of the revoking transaction: if the registrations can't be removed, nothing is revoked. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    void on(UserSessionsRevoked event) {
        events.sessionsRevoked(event);
    }

    private static void safely(String eventName, Runnable handler) {
        try {
            handler.run();
        } catch (RuntimeException ex) {
            log.error("Could not create notifications for {}", eventName, ex);
        }
    }
}
