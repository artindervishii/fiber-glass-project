package com.fiberglassaa.notifications;

import com.fiberglassaa.common.events.AttendanceEventResolved;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.BriefingOverdue;
import com.fiberglassaa.common.events.BriefingSettled;
import com.fiberglassaa.common.events.LeaveRequestCancelled;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.events.LeaveRequestSubmitted;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.QualificationExpiryDue;
import com.fiberglassaa.common.events.QualificationRenewed;
import com.fiberglassaa.common.events.ScheduledExportFinished;
import com.fiberglassaa.common.events.SiteReportReopened;
import com.fiberglassaa.common.events.SiteReportSubmitted;
import com.fiberglassaa.common.events.TimeCorrectionCancelled;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.TimeCorrectionSubmitted;
import com.fiberglassaa.common.events.WeekReviewApproved;
import com.fiberglassaa.common.events.WeekReviewReopened;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Turns domain events into dashboard alerts after their transaction committed. A failure is logged and never
 * reaches the request that caused the event.
 */
@Component
class AlertEventListener {

    private static final Logger log = LoggerFactory.getLogger(AlertEventListener.class);

    private final AdminAlerts alerts;

    AlertEventListener(AdminAlerts alerts) {
        this.alerts = alerts;
    }

    @TransactionalEventListener
    void on(LeaveRequestSubmitted event) {
        safely("LeaveRequestSubmitted", () -> alerts.leaveSubmitted(event));
    }

    @TransactionalEventListener
    void on(LeaveRequestDecided event) {
        safely("LeaveRequestDecided", () -> alerts.leaveDecided(event));
    }

    @TransactionalEventListener
    void on(LeaveRequestCancelled event) {
        safely("LeaveRequestCancelled", () -> alerts.leaveCancelled(event));
    }

    @TransactionalEventListener
    void on(TimeCorrectionDecided event) {
        safely("TimeCorrectionDecided", () -> alerts.correctionDecided(event));
    }

    @TransactionalEventListener
    void on(MissedClockOutDetected event) {
        safely("MissedClockOutDetected", () -> alerts.missedClockOut(event));
    }

    @TransactionalEventListener
    void on(AttendanceSyncProblem event) {
        safely("AttendanceSyncProblem", () -> alerts.syncProblem(event));
    }

    @TransactionalEventListener
    void on(WeekReviewReopened event) {
        safely("WeekReviewReopened", () -> alerts.weekReopened(event));
    }

    @TransactionalEventListener
    void on(WeekReviewApproved event) {
        safely("WeekReviewApproved", () -> alerts.weekApproved(event));
    }

    @TransactionalEventListener
    void on(TimeCorrectionSubmitted event) {
        safely("TimeCorrectionSubmitted", () -> alerts.correctionSubmitted(event));
    }

    @TransactionalEventListener
    void on(TimeCorrectionCancelled event) {
        safely("TimeCorrectionCancelled", () -> alerts.correctionCancelled(event));
    }

    @TransactionalEventListener
    void on(AttendanceEventResolved event) {
        safely("AttendanceEventResolved", () -> alerts.attendanceEventResolved(event));
    }

    @TransactionalEventListener
    void on(ScheduledExportFinished event) {
        safely("ScheduledExportFinished", () -> alerts.scheduledExportFinished(event));
    }

    @TransactionalEventListener
    void on(QualificationExpiryDue event) {
        safely("QualificationExpiryDue", () -> alerts.qualificationExpiry(event));
    }

    @TransactionalEventListener
    void on(QualificationRenewed event) {
        safely("QualificationRenewed", () -> alerts.qualificationRenewed(event));
    }

    @TransactionalEventListener
    void on(BriefingOverdue event) {
        safely("BriefingOverdue", () -> alerts.briefingOverdue(event));
    }

    @TransactionalEventListener
    void on(BriefingSettled event) {
        safely("BriefingSettled", () -> alerts.briefingSettled(event));
    }

    @TransactionalEventListener
    void on(SiteReportSubmitted event) {
        safely("SiteReportSubmitted", () -> alerts.siteReportSubmitted(event));
    }

    @TransactionalEventListener
    void on(SiteReportReopened event) {
        safely("SiteReportReopened", () -> alerts.siteReportReopened(event));
    }

    private static void safely(String eventName, Runnable handler) {
        try {
            handler.run();
        } catch (RuntimeException ex) {
            log.error("Could not update dashboard alerts for {}", eventName, ex);
        }
    }
}
