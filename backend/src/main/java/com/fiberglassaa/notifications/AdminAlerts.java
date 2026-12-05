package com.fiberglassaa.notifications;

import com.fiberglassaa.common.events.AttendanceEventResolved;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.BriefingOverdue;
import com.fiberglassaa.common.events.BriefingSettled;
import com.fiberglassaa.common.events.Decision;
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
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.notifications.api.AlertCategory;
import com.fiberglassaa.notifications.api.AlertTargetType;
import com.fiberglassaa.notifications.api.AlertType;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Raises and resolves dashboard alerts from domain events. Each alert names the review permission whose holders
 * see it (a scoped one for an employee's matter, a global one for compliance alerts); params carry only what the
 * dashboard needs for its text (dates, counts, the leave type, a type or job site name), never notes, report text or
 * medical details.
 */
@Component
class AdminAlerts {

    private static final Logger log = LoggerFactory.getLogger(AdminAlerts.class);

    private final AdminAlertRepository alerts;
    private final JsonMapper json;
    private final Clock clock;
    private final Duration retention;

    AdminAlerts(AdminAlertRepository alerts, JsonMapper json, Clock clock,
                @Value("${app.alerts.retention:P90D}") Duration retention) {
        this.alerts = alerts;
        this.json = json;
        this.clock = clock;
        this.retention = retention;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void leaveSubmitted(LeaveRequestSubmitted event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("leaveType", event.leaveType());
        params.put("startDate", event.startDate().toString());
        params.put("endDate", event.endDate().toString());
        params.put("workingDays", String.valueOf(event.workingDays()));
        raise(AlertType.LEAVE_REQUEST_SUBMITTED, AlertCategory.REQUESTS, ScopedPermission.LEAVE_APPROVE,
                event.employeeId(), params, AlertTargetType.LEAVE_REQUEST, event.leaveRequestId(), null,
                "LEAVE_REQUEST:" + event.leaveRequestId());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void leaveDecided(LeaveRequestDecided event) {
        alerts.resolveTarget(AlertTargetType.LEAVE_REQUEST, event.leaveRequestId(), clock.instant());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void leaveCancelled(LeaveRequestCancelled event) {
        alerts.resolveTarget(AlertTargetType.LEAVE_REQUEST, event.leaveRequestId(), clock.instant());
    }

    /** A submitted correction waits for its reviewers (corrections.approve in scope). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void correctionSubmitted(TimeCorrectionSubmitted event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("date", event.date().toString());
        params.put("type", event.type());
        params.put("reason", event.reason());
        raise(AlertType.CORRECTION_SUBMITTED, AlertCategory.REQUESTS, ScopedPermission.CORRECTIONS_APPROVE,
                event.employeeId(), params, AlertTargetType.TIME_CORRECTION, event.correctionId(), null,
                "TIME_CORRECTION:" + event.correctionId());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void correctionCancelled(TimeCorrectionCancelled event) {
        alerts.resolveTarget(AlertTargetType.TIME_CORRECTION, event.correctionId(), clock.instant());
    }

    /**
     * Once none of the employee's events wait for review, their sync-problem and needs-review alerts close. A sync
     * alert counts every event of a batch, so resolving the one it points at does not close it while others wait.
     * An accepted stop closes that day's missed clock-out.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void attendanceEventResolved(AttendanceEventResolved event) {
        Instant now = clock.instant();
        if (event.stillNeedsReview() == 0) {
            alerts.resolveOfEmployee(List.of(AlertType.SYNC_PROBLEM, AlertType.ATTENDANCE_NEEDS_REVIEW),
                    event.employeeId(), now);
        }
        if (event.stopAccepted() && event.workDate() != null) {
            alerts.resolveDay(AlertType.MISSED_CLOCK_OUT, event.employeeId(), event.workDate(), now);
        }
    }

    /** A decided correction closes its own alert; an approved one also fixes the missed clock-out of that day. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void correctionDecided(TimeCorrectionDecided event) {
        alerts.resolveTarget(AlertTargetType.TIME_CORRECTION, event.correctionId(), clock.instant());
        if (event.decision() == Decision.APPROVED) {
            alerts.resolveDay(AlertType.MISSED_CLOCK_OUT, event.employeeId(), event.date(), clock.instant());
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void missedClockOut(MissedClockOutDetected event) {
        raise(AlertType.MISSED_CLOCK_OUT, AlertCategory.ATTENDANCE, ScopedPermission.ATTENDANCE_RESOLVE,
                event.employeeId(), Map.of("date", event.date().toString()), AlertTargetType.EMPLOYEE_DAY, null,
                event.date(), "MISSED_CLOCK_OUT:" + event.sessionId());
    }

    /** One alert per sync with problems; it opens the review queue at the first affected event. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void syncProblem(AttendanceSyncProblem event) {
        if (event.eventIds().isEmpty()) {
            return;
        }
        UUID first = event.eventIds().getFirst();
        raise(AlertType.SYNC_PROBLEM, AlertCategory.SYSTEM, ScopedPermission.ATTENDANCE_RESOLVE, event.employeeId(),
                Map.of("count", String.valueOf(event.eventIds().size())), AlertTargetType.ATTENDANCE_EVENT, first,
                null, "SYNC:" + first);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void weekReopened(WeekReviewReopened event) {
        raise(AlertType.WEEK_REOPENED, AlertCategory.ATTENDANCE, ScopedPermission.TIMESHEETS_APPROVE, event.employeeId(),
                Map.of("weekStart", event.weekStart().toString(), "reason", event.reason()),
                AlertTargetType.EMPLOYEE_WEEK, null, event.weekStart(),
                "WEEK:" + event.employeeId() + ":" + event.weekStart());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void weekApproved(WeekReviewApproved event) {
        alerts.resolveDay(AlertType.WEEK_REOPENED, event.employeeId(), event.weekStart(), clock.instant());
    }

    /**
     * The owner's personal alert that their scheduled export is in the export history, or failed. Only they see
     * it; params carry the report key only.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void scheduledExportFinished(ScheduledExportFinished event) {
        AlertType type = event.ready() ? AlertType.REPORT_EXPORT_READY : AlertType.REPORT_EXPORT_FAILED;
        String sourceKey = "REPORT_EXPORT:" + event.exportId();
        int added = alerts.insertIfAbsent(type.name(), AlertCategory.SYSTEM.name(), null, null, event.ownerUserId(),
                json.writeValueAsString(Map.of("report", event.report())), AlertTargetType.REPORT_EXPORT.name(),
                event.exportId(), null, sourceKey, clock.instant());
        if (added == 0) {
            log.debug("Alert {} for {} already open", type, sourceKey);
        }
    }

    /**
     * A qualification became EXPIRING_SOON or EXPIRED: holders of qualifications.manage see it, naming the employee.
     * The expiry replaces the open "expiring" alert of the same record.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void qualificationExpiry(QualificationExpiryDue event) {
        Map<String, String> params = new LinkedHashMap<>();
        params.put("typeName", event.typeName());
        params.put("expiresOn", event.expiresOn().toString());
        AlertType type = event.expired() ? AlertType.QUALIFICATION_EXPIRED : AlertType.QUALIFICATION_EXPIRING;
        if (event.expired()) {
            alerts.resolveSource(AlertType.QUALIFICATION_EXPIRING + ":" + event.qualificationId(), clock.instant());
        }
        raiseGlobal(type, GlobalPermission.QUALIFICATIONS_MANAGE, event.employeeId(), params,
                AlertTargetType.QUALIFICATION, event.qualificationId(), null, type + ":" + event.qualificationId());
    }

    /** A record whose expiry changed, or that was deleted, closes its open alerts. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void qualificationRenewed(QualificationRenewed event) {
        alerts.resolveTarget(AlertTargetType.QUALIFICATION, event.qualificationId(), clock.instant());
    }

    /**
     * A briefing with overdue recipients, at most once per briefing and day (the job keeps the day): the day's alert
     * replaces the previous one, so the open alert always carries the current count.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void briefingOverdue(BriefingOverdue event) {
        Instant now = clock.instant();
        alerts.resolveTarget(AlertTargetType.BRIEFING, event.briefingId(), now);
        Map<String, String> params = new LinkedHashMap<>();
        params.put("title", event.title());
        params.put("dueOn", event.dueOn().toString());
        params.put("count", String.valueOf(event.overdueRecipients()));
        raiseGlobal(AlertType.BRIEFING_OVERDUE, GlobalPermission.BRIEFINGS_MANAGE, null, params,
                AlertTargetType.BRIEFING, event.briefingId(), event.day(),
                "BRIEFING_OVERDUE:" + event.briefingId() + ":" + event.day());
    }

    /** Nobody is overdue any more (all confirmed, archived, or the due date moved): the open alert closes. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void briefingSettled(BriefingSettled event) {
        alerts.resolveTarget(AlertTargetType.BRIEFING, event.briefingId(), clock.instant());
    }

    /** A submitted site report with obstructions or incidents: the job site name and date only, never report text. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void siteReportSubmitted(SiteReportSubmitted event) {
        if (!event.hasObstructions() && !event.hasIncidents()) {
            return;
        }
        Map<String, String> params = new LinkedHashMap<>();
        params.put("jobSiteName", event.jobSiteName());
        params.put("date", event.date().toString());
        params.put("obstructions", String.valueOf(event.hasObstructions()));
        params.put("incidents", String.valueOf(event.hasIncidents()));
        raiseGlobal(AlertType.SITE_REPORT_ISSUES, GlobalPermission.SITEREPORTS_READ, null, params,
                AlertTargetType.SITE_REPORT, event.reportId(), event.date(), "SITE_REPORT:" + event.reportId());
    }

    /** A reopened report is a draft again: its alert closes until it is submitted again. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void siteReportReopened(SiteReportReopened event) {
        alerts.resolveTarget(AlertTargetType.SITE_REPORT, event.reportId(), clock.instant());
    }

    /** Alerts are a feed, not the queue itself: they are dropped after the retention period, open or not. */
    @Scheduled(cron = "${app.alerts.cleanup-cron:0 50 3 * * *}")
    @Transactional
    public void deleteOld() {
        int deleted = alerts.deleteCreatedBefore(clock.instant().minus(retention));
        if (deleted > 0) {
            log.info("Deleted {} dashboard alerts older than {}", deleted, retention);
        }
    }

    private void raise(AlertType type, AlertCategory category, ScopedPermission permission, UUID employeeId,
                       Map<String, String> params, AlertTargetType targetType, @Nullable UUID targetId,
                       @Nullable LocalDate targetDate, String sourceKey) {
        int added = alerts.insertIfAbsent(type.name(), category.name(), permission.name(), employeeId, null,
                json.writeValueAsString(params), targetType.name(), targetId, targetDate, sourceKey, clock.instant());
        if (added == 0) {
            log.debug("Alert {} for {} already open", type, sourceKey);
        }
    }

    private void raiseGlobal(AlertType type, GlobalPermission permission, @Nullable UUID employeeId,
                             Map<String, String> params, AlertTargetType targetType, UUID targetId,
                             @Nullable LocalDate targetDate, String sourceKey) {
        int added = alerts.insertGlobalIfAbsent(type.name(), AlertCategory.COMPLIANCE.name(), permission.name(),
                employeeId, json.writeValueAsString(params), targetType.name(), targetId, targetDate, sourceKey,
                clock.instant());
        if (added == 0) {
            log.debug("Alert {} for {} already open", type, sourceKey);
        }
    }
}
