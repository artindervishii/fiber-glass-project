package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.organization.CompanySettingsService;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checks and applies time corrections to attendance records for the corrections module. An approval never
 * edits what a device sent: it moves an event's effective time, sets a corrected break total, confirms a
 * system stop or adds correction events, then recomputes the day. Invalid requests fail with
 * CORRECTION_INVALID.
 */
@Service
public class AttendanceCorrections {

    /** What a correction asks for; null start/end/break keep the recorded value. No session: a whole forgotten session. */
    public record Change(LocalDate date, @Nullable UUID sessionId, @Nullable Instant startAt, @Nullable Instant endAt,
                         @Nullable Integer breakMinutes) {
    }

    /**
     * The recorded values of the session (all null without a session) and the day's worked minutes if the
     * change is applied (null while the session would still have no end).
     */
    public record Check(@Nullable Instant originalStartAt, @Nullable Instant originalEndAt,
                        @Nullable Integer originalBreakMinutes, @Nullable Integer requestedWorkedMinutes) {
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

    /** Validates the change against the recorded day. */
    @Transactional(readOnly = true)
    public Check check(UUID employeeId, Change change) {
        maintenance.refreshIfDue(employeeId);
        EmployeeInfo employee = employees.get(employeeId);
        return validate(employee, change, clock.instant()).check();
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
        locks.lock(employeeId);
        Instant now = clock.instant();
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
            if (change.breakMinutes() != null) {
                start.correctBreak(change.breakMinutes(), correctionId, now);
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
        projection.recompute(employeeId, employee.timeZone(), settings.attendancePolicy(),
                Objects.requireNonNull(from));

        SessionView after = records.session(employeeId, sessionId)
                .orElseThrow(() -> invalid("The corrected session conflicts with recorded attendance."));
        if (!after.startedAt().equals(validated.startAt())
                || (validated.endAt() != null && !validated.endAt().equals(after.clockOutAt()))) {
            throw invalid("The corrected session conflicts with recorded attendance.");
        }
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("correctionId", correctionId.toString());
        details.put("before", values(session == null ? null : session.startedAt(),
                session == null ? null : session.clockOutAt(), validated.check().originalBreakMinutes()));
        details.put("after", values(after.startedAt(), after.clockOutAt(), SessionMath.breakMinutes(after, now)));
        audit.record("ATTENDANCE_CORRECTED", "WORK_SESSION", sessionId, employeeId, details);
        return sessionId;
    }

    private record Validated(@Nullable SessionView session, Instant startAt, @Nullable Instant endAt, Check check) {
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

        Integer requestedWorked = null;
        if (end != null) {
            long worked = Duration.between(start, end).toSeconds() - breakMinutes * 60L;
            int otherMinutes = 0;
            for (SessionView other : nearby) {
                if (other.workDate().equals(date) && (session == null || !other.id().equals(session.id()))) {
                    otherMinutes += SessionMath.workedMinutes(other, now);
                }
            }
            requestedWorked = otherMinutes + SessionMath.minutes(worked);
        }
        Check check = new Check(session == null ? null : session.startedAt(),
                session == null ? null : session.clockOutAt(), originalBreak, requestedWorked);
        return new Validated(session, start, end, check);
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

    private static ApiException invalid(String detail) {
        return new ApiException(ErrorCode.CORRECTION_INVALID, detail);
    }
}
