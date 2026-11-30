package com.fiberglassaa.attendance;

import com.fiberglassaa.common.events.DailyLimitReached;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Scheduled attendance checks. Each step is idempotent and safe on restart or on several instances:
 * stops are recomputed under the employee's lock, and every alert is claimed in the database before it
 * is published, once per session. One employee's failure never stops the others.
 */
@Component
class AttendanceJobs {

    private static final Logger log = LoggerFactory.getLogger(AttendanceJobs.class);

    private final WorkSessionRepository sessions;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AttendanceMaintenance maintenance;
    private final AttendanceAlerts alerts;
    private final ApplicationEventPublisher publisher;
    private final TransactionTemplate transactions;
    private final Clock clock;

    AttendanceJobs(WorkSessionRepository sessions, EmployeeDirectory employees, CompanySettingsService settings,
                   AttendanceMaintenance maintenance, AttendanceAlerts alerts, ApplicationEventPublisher publisher,
                   PlatformTransactionManager transactionManager, Clock clock) {
        this.sessions = sessions;
        this.employees = employees;
        this.settings = settings;
        this.maintenance = maintenance;
        this.alerts = alerts;
        this.publisher = publisher;
        this.transactions = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.attendance.check-interval-ms:300000}",
            initialDelayString = "${app.attendance.check-initial-delay-ms:60000}")
    void run() {
        applyAutoStops();
        announceDailyLimits();
        announceMissedClockOuts();
    }

    /** Ends (or flags as overdue) open sessions that are past their auto-stop time. */
    void applyAutoStops() {
        AttendancePolicy policy = settings.attendancePolicy();
        Set<UUID> employeeIds = sessions.findByEndKind(SessionEndKind.OPEN).stream()
                .map(WorkSession::getEmployeeId)
                .collect(Collectors.toSet());
        for (UUID employeeId : employeeIds) {
            perEmployee(employeeId, () -> employees.find(employeeId)
                    .ifPresent(employee -> maintenance.refreshIfDue(employee, policy)));
        }
    }

    /** DailyLimitReached once for each open, unconfirmed session whose day reached the daily limit. */
    void announceDailyLimits() {
        AttendancePolicy policy = settings.attendancePolicy();
        Instant now = clock.instant();
        for (WorkSession open : sessions.findByEndKind(SessionEndKind.OPEN)) {
            SessionView session = open.toView();
            if (session.limitConfirmed() || session.overdue()) {
                continue;
            }
            List<SessionView> day = sessions.findByEmployeeIdAndWorkDateBetweenOrderByStartedAt(session.employeeId(),
                    session.workDate(), session.workDate()).stream().map(WorkSession::toView).toList();
            long worked = day.stream().mapToLong(s -> SessionMath.workedSeconds(s, now)).sum();
            if (worked >= policy.dailyLimitMinutes() * 60L) {
                perEmployee(session.employeeId(), () -> {
                    if (alerts.claim(session.id(), AttendanceAlerts.DAILY_LIMIT_REACHED, now)) {
                        publisher.publishEvent(new DailyLimitReached(session.employeeId(), session.id(),
                                session.workDate()));
                    }
                });
            }
        }
    }

    /** MissedClockOutDetected once for each session without a clock-out. */
    void announceMissedClockOuts() {
        Instant now = clock.instant();
        for (AttendanceAlerts.MissedClockOut missed : alerts.unannouncedMissedClockOuts()) {
            perEmployee(missed.employeeId(), () -> {
                if (alerts.claim(missed.sessionId(), AttendanceAlerts.MISSED_CLOCK_OUT, now)) {
                    publisher.publishEvent(new MissedClockOutDetected(missed.employeeId(), missed.sessionId(),
                            missed.workDate()));
                }
            });
        }
    }

    private void perEmployee(UUID employeeId, Runnable step) {
        try {
            transactions.executeWithoutResult(status -> step.run());
        } catch (DataAccessException ex) {
            log.error("Attendance check failed for employee {}; retried on the next run", employeeId, ex);
        }
    }
}
