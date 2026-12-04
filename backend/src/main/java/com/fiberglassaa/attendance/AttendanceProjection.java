package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.organization.AttendancePolicy;
import jakarta.persistence.EntityManager;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Recomputes an employee's attendance from {@code from} on: replays the stored events through the
 * {@link SessionProjector}, stores each event's status, adds or voids system stops and rewrites the
 * session rows. The replay starts at the beginning of a day on which no earlier session was still
 * running, so late, out-of-order and corrected events always land in a complete day. Callers hold the
 * employee's {@link AttendanceLocks lock}.
 */
@Component
class AttendanceProjection {

    /**
     * Outcome of a recomputation.
     *
     * @param newProblemEventIds device events that turned rejected or flagged because of it
     * @param newlyRejectedAt    events of any source that counted before (accepted or flagged) and are rejected
     *                           now, with their effective time
     */
    record Outcome(Set<UUID> newProblemEventIds, Map<UUID, Instant> newlyRejectedAt) {
    }

    private static final int MAX_WINDOW_STEPS = 400;

    private final AttendanceEventRepository events;
    private final WorkSessionRepository sessions;
    private final EntityManager entityManager;
    private final Clock clock;

    AttendanceProjection(AttendanceEventRepository events, WorkSessionRepository sessions, EntityManager entityManager,
                         Clock clock) {
        this.events = events;
        this.sessions = sessions;
        this.entityManager = entityManager;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Outcome recompute(UUID employeeId, ZoneId zone, AttendancePolicy policy, Instant from) {
        Instant now = clock.instant();
        entityManager.flush();
        Instant windowStart = windowStart(employeeId, zone, from);
        List<AttendanceEvent> stored = events.findWindow(employeeId, windowStart);
        Map<UUID, AttendanceEventStatus> before = stored.stream()
                .collect(Collectors.toMap(AttendanceEvent::getId, AttendanceEvent::getStatus));

        List<SessionProjector.Event> input = stored.stream()
                .filter(event -> !event.isDerivedSystemStop())
                .map(AttendanceProjection::toInput)
                .toList();
        SessionProjector.Rules rules = new SessionProjector.Rules(zone, policy.dailyLimitMinutes(),
                policy.minBreakSeconds(), policy.autoStopUnconfirmedAtMidnight());
        SessionProjector.Result result = SessionProjector.project(input, rules, now);

        Map<UUID, UUID> systemStopIds = reconcileSystemStops(employeeId, zone, stored, result, now);

        Set<UUID> problems = new HashSet<>();
        Map<UUID, Instant> newlyRejected = new HashMap<>();
        for (AttendanceEvent event : stored) {
            SessionProjector.Verdict verdict = result.verdicts().get(event.getId());
            if (verdict == null) {
                continue;
            }
            event.applyVerdict(verdict.status(), verdict.code(), verdict.sessionId(), verdict.workDate(), now);
            boolean problem = verdict.status() == AttendanceEventStatus.REJECTED
                    || verdict.status() == AttendanceEventStatus.NEEDS_REVIEW;
            AttendanceEventStatus previous = before.get(event.getId());
            if (problem && event.getSource() == EventSource.DEVICE && previous != verdict.status()) {
                problems.add(event.getId());
            }
            if (verdict.status() == AttendanceEventStatus.REJECTED && (previous == AttendanceEventStatus.ACCEPTED
                    || previous == AttendanceEventStatus.NEEDS_REVIEW)) {
                newlyRejected.put(event.getId(), event.getEffectiveAt());
            }
        }
        writeSessions(employeeId, windowStart, result.sessions(), systemStopIds, now);
        return new Outcome(problems, newlyRejected);
    }

    /**
     * Start of the replay: the beginning of the (employee-local) day of {@code from}, moved back while a
     * session that started earlier was still running at that point.
     */
    Instant windowStart(UUID employeeId, ZoneId zone, Instant from) {
        Instant at = from;
        for (int step = 0; step < MAX_WINDOW_STEPS; step++) {
            List<WorkSession> spanning = sessions.findSpanning(employeeId, at);
            if (!spanning.isEmpty()) {
                at = spanning.getFirst().getStartedAt();
            }
            Instant dayStart = LocalDate.ofInstant(at, zone).atStartOfDay(zone).toInstant();
            List<WorkSession> spanningDayStart = sessions.findSpanning(employeeId, dayStart);
            if (spanningDayStart.isEmpty()) {
                return dayStart;
            }
            at = spanningDayStart.getFirst().getStartedAt();
        }
        throw new IllegalStateException("No replay start found for employee " + employeeId);
    }

    /** Stores the system stops the replay needs and voids the ones it no longer needs. */
    private Map<UUID, UUID> reconcileSystemStops(UUID employeeId, ZoneId zone, List<AttendanceEvent> stored,
                                                 SessionProjector.Result result, Instant now) {
        Map<UUID, AttendanceEvent> derived = stored.stream()
                .filter(AttendanceEvent::isDerivedSystemStop)
                .collect(Collectors.toMap(AttendanceEvent::getClientEventId, Function.identity()));
        Map<UUID, UUID> stopIdBySession = new HashMap<>();
        for (SessionProjector.SystemStop stop : result.systemStops()) {
            UUID clientEventId = systemStopClientId(stop.sessionId(), stop.at());
            AttendanceEvent event = derived.remove(clientEventId);
            if (event == null) {
                event = events.save(AttendanceEvent.systemStop(employeeId, clientEventId, stop.at(), now, zone.getId()));
            }
            event.moveSystemStop(stop.at(), now);
            event.applyVerdict(AttendanceEventStatus.NEEDS_REVIEW, null, stop.sessionId(), stop.workDate(), now);
            stopIdBySession.put(stop.sessionId(), event.getId());
        }
        for (AttendanceEvent obsolete : derived.values()) {
            obsolete.applyVerdict(AttendanceEventStatus.VOIDED, null, null, null, now);
        }
        entityManager.flush();
        return stopIdBySession;
    }

    private void writeSessions(UUID employeeId, Instant windowStart, List<SessionProjector.Session> projected,
                               Map<UUID, UUID> systemStopIds, Instant now) {
        Map<UUID, WorkSession> existing = sessions.findByEmployeeIdAndStartedAtGreaterThanEqual(employeeId, windowStart)
                .stream().collect(Collectors.toMap(WorkSession::getId, Function.identity()));
        Set<UUID> kept = new HashSet<>();
        List<Runnable> openings = new ArrayList<>();
        List<WorkSession> inserts = new ArrayList<>();
        for (SessionProjector.Session session : projected) {
            UUID stopEventId = session.endKind() == SessionEndKind.AUTO_STOPPED
                    ? systemStopIds.get(session.id())
                    : session.stopEventId();
            kept.add(session.id());
            WorkSession row = existing.get(session.id());
            if (row == null) {
                WorkSession created = new WorkSession(session.id(), employeeId);
                created.update(session, stopEventId, now);
                inserts.add(created);
            } else if (session.endKind() == SessionEndKind.OPEN) {
                openings.add(() -> row.update(session, stopEventId, now));
            } else {
                row.update(session, stopEventId, now);
            }
        }
        existing.values().stream().filter(row -> !kept.contains(row.getId())).forEach(sessions::delete);
        // Closing and deleting first keeps "one open session per employee" true after every statement.
        entityManager.flush();
        openings.forEach(Runnable::run);
        entityManager.flush();
        inserts.forEach(entityManager::persist);
        entityManager.flush();
    }

    static UUID systemStopClientId(UUID sessionId, Instant at) {
        return UUID.nameUUIDFromBytes(("system-stop:" + sessionId + ":" + at.toEpochMilli())
                .getBytes(StandardCharsets.UTF_8));
    }

    private static SessionProjector.Event toInput(AttendanceEvent event) {
        return new SessionProjector.Event(event.getId(), event.getClientEventId(), event.getSource(), event.getType(),
                event.getEffectiveAt(), event.getReceivedAt(), event.getJobSiteId(), event.getLocationStatus(),
                event.getGate(), event.getGateCode(), event.getResolutionDecision(), event.getVoidsClientEventId(),
                event.getCorrectedBreakMinutes(), event.isCorrected());
    }

    static @Nullable Instant earliest(@Nullable Instant a, @Nullable Instant b) {
        if (a == null) {
            return b;
        }
        if (b == null) {
            return a;
        }
        return a.isBefore(b) ? a : b;
    }
}
