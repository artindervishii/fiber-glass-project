package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.CompanySettingsService;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

/**
 * Previews and applies time corrections to attendance records for the corrections module. An approval never
 * edits what a device sent: it moves an event's effective time, sets a corrected break total, confirms a
 * system stop or adds correction events, then recomputes the day. A preview runs the same code and rolls
 * it back. Invalid requests fail with CORRECTION_INVALID, among them any change that would reject an event
 * that counts now (a recorded break left outside the session, for example): a correction never clips
 * breaks or turns accepted events into rejected ones.
 */
@Service
public class AttendanceCorrections {

    /** What a correction asks for; null start/end/break keep the recorded value. No session: a whole forgotten session. */
    public record Change(LocalDate date, @Nullable UUID sessionId, @Nullable Instant startAt, @Nullable Instant endAt,
                         @Nullable Integer breakMinutes) {
    }

    /**
     * What approving a change would do, computed by running the approval itself and rolling it back:
     * the session's recorded values (all null without a session), the day's worked minutes now and the
     * day's worked minutes once approved.
     */
    public record Preview(@Nullable Instant originalStartAt, @Nullable Instant originalEndAt,
                          @Nullable Integer originalBreakMinutes, int currentWorkedMinutes,
                          int requestedWorkedMinutes) {
    }

    private final AttendanceRecords records;
    private final AttendanceMaintenance maintenance;
    private final AttendanceEventRepository events;
    private final AttendanceLocks locks;
    private final AttendanceProjection projection;
    private final EmployeeDirectory employees;
    private final CompanySettingsService settings;
    private final AuditService audit;
    private final Clock clock;

    AttendanceCorrections(AttendanceRecords records, AttendanceMaintenance maintenance,
                          AttendanceEventRepository events, AttendanceLocks locks,
                          AttendanceProjection projection, EmployeeDirectory employees, CompanySettingsService settings,
                          AuditService audit, Clock clock) {
        this.records = records;
        this.maintenance = maintenance;
        this.events = events;
        this.locks = locks;
        this.projection = projection;
        this.employees = employees;
        this.settings = settings;
        this.audit = audit;
        this.clock = clock;
    }

    /**
     * Checks the change and computes the day as it would be after approval, through the same code as
     * {@link #apply}, in its own transaction that is always rolled back: nothing is stored or audited.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Preview preview(UUID employeeId, Change change) {
        // Before taking the lock: the refresh runs in its own transaction and takes it too.
        maintenance.refreshIfDue(employeeId);
        EmployeeInfo employee = employees.get(employeeId);
        locks.lock(employeeId);
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        Instant now = clock.instant();
        int current = workedMinutes(employeeId, change.date(), now);
        Applied applied = applyChange(employee, UUID.randomUUID(), change, now);
        int requested = workedMinutes(employeeId, change.date(), now);
        SessionView before = applied.before();
        return new Preview(before == null ? null : before.startedAt(), before == null ? null : before.clockOutAt(),
                applied.originalBreakMinutes(), current, requested);
    }

    /**
     * Applies an approved correction in the caller's transaction and returns the session it changed or
     * created. Takes the employee's attendance lock and checks the change again first.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public UUID apply(UUID employeeId, UUID correctionId, Change change) {
        // Before taking the lock: the refresh runs in its own transaction and takes it too.
        maintenance.refreshIfDue(employeeId);
        EmployeeInfo employee = employees.get(employeeId);
        Instant now = clock.instant();
        Applied applied = applyChange(employee, correctionId, change, now);
        SessionView before = applied.before();
        SessionView after = applied.after();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("correctionId", correctionId.toString());
        details.put("before", values(before == null ? null : before.startedAt(),
                before == null ? null : before.clockOutAt(), applied.originalBreakMinutes()));
        details.put("after", values(after.startedAt(), after.clockOutAt(), SessionMath.breakMinutes(after, now)));
        audit.record("ATTENDANCE_CORRECTED", "WORK_SESSION", after.id(), employeeId, details);
        return after.id();
    }

    /** The session before and after, and its break total before the change. */
    private record Applied(@Nullable SessionView before, SessionView after, @Nullable Integer originalBreakMinutes) {
    }

    /** Locks, checks, changes the events and recomputes the day; shared by approval and preview. */
    private Applied applyChange(EmployeeInfo employee, UUID correctionId, Change change, Instant now) {
        UUID employeeId = employee.id();
        locks.lock(employeeId);
        Validated validated = validate(employee, change, now);
        String zone = employee.timeZone().getId();
        SessionView session = validated.session();
        UUID sessionId;
        Instant from;
        if (session == null) {
            AttendanceEvent start = events.save(AttendanceEvent.fromCorrection(employeeId,
                    correctionEventId(correctionId, "start"), AttendanceEventType.WORK_START, validated.startAt(), now,
                    zone, correctionId));
            if (change.breakMinutes() != null) {
                start.correctBreak(change.breakMinutes(), correctionId, now);
            }
            events.save(AttendanceEvent.fromCorrection(employeeId, correctionEventId(correctionId, "stop"),
                    AttendanceEventType.WORK_STOP, Objects.requireNonNull(validated.endAt()), now, zone, correctionId));
            sessionId = start.getId();
            from = validated.startAt();
        } else {
            sessionId = session.id();
            from = session.startedAt();
            AttendanceEvent start = event(session.id());
            if (change.startAt() != null && !change.startAt().equals(session.startedAt())) {
                start.correctTime(change.startAt(), correctionId, now);
                from = AttendanceProjection.earliest(from, change.startAt());
            }
            Integer breakMinutes = change.breakMinutes();
            if (breakMinutes == null && change.endAt() != null && session.missingClockOut() && endlessBreak(session)) {
                // A break that never ended would otherwise run until the new end; keep the recorded total the
                // form showed and the checks used.
                breakMinutes = validated.originalBreakMinutes();
            }
            if (breakMinutes != null) {
                start.correctBreak(breakMinutes, correctionId, now);
            }
            if (change.endAt() != null) {
                UUID stopEventId = session.stopEventId();
                if (stopEventId == null) {
                    events.save(AttendanceEvent.fromCorrection(employeeId, correctionEventId(correctionId, "stop"),
                            AttendanceEventType.WORK_STOP, change.endAt(), now, zone, correctionId));
                } else {
                    AttendanceEvent stop = event(stopEventId);
                    if (stop.isDerivedSystemStop()) {
                        stop.pinSystemStop(change.endAt(), correctionId, now);
                    } else {
                        stop.correctTime(change.endAt(), correctionId, now);
                    }
                }
            }
        }
        AttendanceProjection.Outcome outcome = projection.recompute(employeeId, employee.timeZone(),
                settings.attendancePolicy(), Objects.requireNonNull(from));
        if (!outcome.newlyRejectedAt().isEmpty()) {
            throw eventsOutsideSession(change, validated.startAt(), outcome.newlyRejectedAt().values());
        }

        SessionView after = records.session(employeeId, sessionId)
                .orElseThrow(() -> invalid("The corrected session conflicts with recorded attendance."));
        if (!after.startedAt().equals(validated.startAt())
                || (validated.endAt() != null && !validated.endAt().equals(after.clockOutAt()))) {
            throw invalid("The corrected session conflicts with recorded attendance.");
        }
        return new Applied(session, after, validated.originalBreakMinutes());
    }

    private static boolean endlessBreak(SessionView session) {
        return !session.breaks().isEmpty() && session.breaks().getLast().endedAt() == null;
    }

    /** Worked minutes of the work day as the timesheet shows them (sum of its sessions). */
    private int workedMinutes(UUID employeeId, LocalDate date, Instant now) {
        return records.sessions(employeeId, date, date).stream()
                .mapToInt(session -> SessionMath.workedMinutes(session, now))
                .sum();
    }

    private record Validated(@Nullable SessionView session, Instant startAt, @Nullable Instant endAt,
                             @Nullable Integer originalBreakMinutes) {
    }

    private Validated validate(EmployeeInfo employee, Change change, Instant now) {
        ZoneId zone = employee.timeZone();
        LocalDate date = change.date();
        List<SessionView> nearby = records.sessions(employee.id(), date.minusDays(1), date.plusDays(1));
        SessionView session = null;
        if (change.sessionId() != null) {
            session = nearby.stream().filter(s -> s.id().equals(change.sessionId())).findFirst()
                    .orElseThrow(() -> invalid("The session is not on that day."));
            if (!session.workDate().equals(date)) {
                throw invalid("The session is not on that day.");
            }
        }
        Instant start = change.startAt() != null ? change.startAt() : session != null ? session.startedAt() : null;
        if (start == null) {
            throw invalid("A start time is required.");
        }
        Instant end = change.endAt() != null ? change.endAt() : session != null ? session.clockOutAt() : null;
        if (session == null && end == null) {
            throw invalid("A new session needs a start and an end.");
        }
        Integer originalBreak = session == null ? null : SessionMath.breakMinutes(session, now);
        int breakMinutes = change.breakMinutes() != null ? change.breakMinutes()
                : originalBreak != null ? originalBreak : 0;

        if (!LocalDate.ofInstant(start, zone).equals(date)) {
            throw invalid("The start must be on the corrected day.");
        }
        if (start.isAfter(now) || (end != null && end.isAfter(now))) {
            throw invalid("Times in the future cannot be requested.");
        }
        Instant until = end != null ? end : now;
        if (end != null && !end.isAfter(start)) {
            throw invalid("The end must be after the start.");
        }
        if (end != null && end.isAfter(AutoStopRule.endOfDay(date.plusDays(1), zone))) {
            throw invalid("The end is too long after the start day.");
        }
        if (breakMinutes * 60L > Duration.between(start, until).toSeconds()) {
            throw invalid("The break is longer than the session.");
        }
        if (session != null && !changes(session, change, originalBreak)) {
            throw invalid("The request does not change anything.");
        }
        for (SessionView other : nearby) {
            if (session != null && other.id().equals(session.id())) {
                continue;
            }
            Instant otherEnd = other.endedAt() != null ? other.endedAt() : now;
            if (other.startedAt().isBefore(until) && start.isBefore(otherEnd)) {
                throw invalid("The corrected session overlaps another session.");
            }
        }

        return new Validated(session, start, end, originalBreak);
    }

    private static boolean changes(SessionView session, Change change, @Nullable Integer originalBreak) {
        return (change.startAt() != null && !change.startAt().equals(session.startedAt()))
                || (change.endAt() != null && !change.endAt().equals(session.clockOutAt()))
                || (change.breakMinutes() != null && !change.breakMinutes().equals(originalBreak));
    }

    private AttendanceEvent event(UUID eventId) {
        return events.findById(eventId).orElseThrow(() -> new IllegalStateException("Event " + eventId + " is missing"));
    }

    private static UUID correctionEventId(UUID correctionId, String role) {
        return UUID.nameUUIDFromBytes(("correction:" + correctionId + ":" + role).getBytes(StandardCharsets.UTF_8));
    }

    private static Map<String, Object> values(@Nullable Instant start, @Nullable Instant end,
                                              @Nullable Integer breakMinutes) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("startAt", start == null ? null : start.toString());
        values.put("endAt", end == null ? null : end.toString());
        values.put("breakMinutes", breakMinutes);
        return values;
    }

    /**
     * Recorded attendance would no longer fit the corrected session. The field is the time that left it out:
     * the start when an event now lies before it, otherwise the end.
     */
    private static ApiException eventsOutsideSession(Change change, Instant startAt, Collection<Instant> rejectedAt) {
        boolean beforeStart = change.startAt() != null && rejectedAt.stream().anyMatch(at -> at.isBefore(startAt));
        String field = beforeStart || change.endAt() == null ? "requested.startAt" : "requested.endAt";
        return new ApiException(ErrorCode.CORRECTION_INVALID,
                "Recorded attendance would fall outside the corrected session.",
                List.of(new ApiFieldError(field, FieldErrorCode.INVALID)));
    }

    private static ApiException invalid(String detail) {
        return new ApiException(ErrorCode.CORRECTION_INVALID, detail);
    }
}
