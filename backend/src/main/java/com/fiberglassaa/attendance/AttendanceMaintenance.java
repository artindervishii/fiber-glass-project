package com.fiberglassaa.attendance;

import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies the auto-stop rule to an open session as soon as it is due: from the scheduled job and before
 * every status, timesheet or correction read, so nobody sees a session running past its stop time. Runs
 * in its own transaction, so read-only callers can use it before they read.
 */
@Service
public class AttendanceMaintenance {

    private final WorkSessionRepository sessions;
    private final AttendanceLocks locks;
    private final AttendanceProjection projection;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final Clock clock;

    AttendanceMaintenance(WorkSessionRepository sessions, AttendanceLocks locks, AttendanceProjection projection,
                          EmployeeDirectory employees, CompanySettingsService settings, Clock clock) {
        this.sessions = sessions;
        this.locks = locks;
        this.projection = projection;
        this.employees = employees;
        this.settings = settings;
        this.clock = clock;
    }

    /** Recomputes the employee's open session when it is past its auto-stop time; true when it did. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean refreshIfDue(UUID employeeId) {
        Optional<SessionView> open = sessions.findByEmployeeIdAndEndKind(employeeId, SessionEndKind.OPEN)
                .map(WorkSession::toView);
        if (open.isEmpty()) {
            return false;
        }
        Optional<EmployeeInfo> employee = employees.find(employeeId);
        if (employee.isEmpty()) {
            return false;
        }
        AttendancePolicy policy = settings.attendancePolicy();
        SessionView session = open.get();
        if (session.overdue() && !policy.autoStopUnconfirmedAtMidnight()) {
            return false;
        }
        List<SessionView> sameDay = sessions.findByEmployeeIdAndWorkDateBetweenOrderByStartedAt(employeeId,
                session.workDate(), session.workDate()).stream().map(WorkSession::toView).toList();
        Instant due = AutoStopRule.dueAt(session, sameDay, employee.get().timeZone(), policy.dailyLimitMinutes());
        if (clock.instant().isBefore(due)) {
            return false;
        }
        locks.lock(employeeId);
        projection.recompute(employeeId, employee.get().timeZone(), policy, session.startedAt());
        return true;
    }
}
