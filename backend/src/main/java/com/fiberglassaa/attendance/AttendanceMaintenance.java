package com.fiberglassaa.attendance;

import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.AttendancePolicy;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies the auto-stop rule to an open session as soon as it is due, from the scheduled job and before
 * a status snapshot, so nobody sees a session running past its stop time.
 */
@Component
class AttendanceMaintenance {

    private final WorkSessionRepository sessions;
    private final AttendanceLocks locks;
    private final AttendanceProjection projection;
    private final Clock clock;

    AttendanceMaintenance(WorkSessionRepository sessions, AttendanceLocks locks, AttendanceProjection projection,
                          Clock clock) {
        this.sessions = sessions;
        this.locks = locks;
        this.projection = projection;
        this.clock = clock;
    }

    /** Recomputes the employee's open session when it is past its auto-stop time; true when it did. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean refreshIfDue(EmployeeInfo employee, AttendancePolicy policy) {
        Optional<SessionView> open = sessions.findByEmployeeIdAndEndKind(employee.id(), SessionEndKind.OPEN)
                .map(WorkSession::toView);
        if (open.isEmpty()) {
            return false;
        }
        SessionView session = open.get();
        if (session.overdue() && !policy.autoStopUnconfirmedAtMidnight()) {
            return false;
        }
        List<SessionView> sameDay = sessions.findByEmployeeIdAndWorkDateBetweenOrderByStartedAt(employee.id(),
                session.workDate(), session.workDate()).stream().map(WorkSession::toView).toList();
        Instant due = AutoStopRule.dueAt(session, sameDay, employee.timeZone(), policy.dailyLimitMinutes());
        if (clock.instant().isBefore(due)) {
            return false;
        }
        locks.lock(employee.id());
        projection.recompute(employee.id(), employee.timeZone(), policy, session.startedAt());
        return true;
    }
}
