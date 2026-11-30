package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.attendance.api.ResolutionDecision;
import com.fiberglassaa.common.error.ErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * The attendance state machine. Replays the events of a window (which starts while nobody works) in
 * time order, rebuilds the sessions and breaks, and decides each event's status. Pure: no Spring, no
 * database, no clock except the {@code now} passed in.
 *
 * <ul>
 *   <li>No start while a session is open (ATTENDANCE_SESSION_ALREADY_OPEN), no break without a session,
 *       no second break, no resume without a break, no stop without an open session
 *       (ATTENDANCE_INVALID_TRANSITION). Stopping during a break ends the break.</li>
 *   <li>VOID cancels the device start it names; events only valid because of that start fall away.</li>
 *   <li>Breaks shorter than {@code minBreakSeconds} are discarded.</li>
 *   <li>A session belongs to the day it started (employee time zone), however late it ends.</li>
 *   <li>Unstopped sessions end at {@link AutoStopRule} time with a system stop (a missing clock-out);
 *       with auto-stop disabled only when the next start needs it. LIMIT_CONFIRMED keeps a session open
 *       past its first midnight; a late one reopens a session the system stopped.</li>
 *   <li>Rejected events (invalid input, rejected by a supervisor, or an invalid transition) change
 *       nothing. Events flagged for review count until a supervisor rejects them.</li>
 * </ul>
 */
final class SessionProjector {

    /** An event as the projector sees it; {@code at} is the effective (possibly corrected) time. */
    record Event(UUID id, UUID clientEventId, EventSource source, AttendanceEventType type, Instant at,
                 Instant receivedAt, @Nullable UUID jobSiteId, @Nullable LocationStatus locationStatus,
                 EventGate gate, @Nullable ErrorCode gateCode, @Nullable ResolutionDecision resolution,
                 @Nullable UUID voidsClientEventId, @Nullable Integer breakOverrideMinutes, boolean corrected) {
    }

    record Rules(ZoneId zone, int dailyLimitMinutes, int minBreakSeconds, boolean autoStopUnconfirmedAtMidnight) {
    }

    record Verdict(AttendanceEventStatus status, @Nullable ErrorCode code, @Nullable UUID sessionId,
                   @Nullable LocalDate workDate) {
    }

    /** A rebuilt session. An AUTO_STOPPED session has no stop event yet: see {@link Result#systemStops()}. */
    record Session(UUID id, LocalDate workDate, Instant startedAt, @Nullable Instant endedAt, SessionEndKind endKind,
                   @Nullable UUID stopEventId, @Nullable UUID jobSiteId, @Nullable LocationStatus startLocationStatus,
                   @Nullable LocationStatus stopLocationStatus, List<BreakPeriod> breaks,
                   @Nullable Integer breakOverrideMinutes, boolean limitConfirmed, boolean needsReview,
                   boolean corrected, boolean overdue) {
    }

    /** A stop the server stores for an AUTO_STOPPED session. */
    record SystemStop(UUID sessionId, LocalDate workDate, Instant at) {
    }

    record Result(Map<UUID, Verdict> verdicts, List<Session> sessions, List<SystemStop> systemStops) {
    }

    /** Same-instant order: a break ends before the session stops, a session stops before the next starts. */
    private static final Comparator<Event> ORDER = Comparator.comparing(Event::at)
            .thenComparingInt(e -> rank(e.type()))
            .thenComparing(Event::receivedAt)
            .thenComparing(Event::id);

    private SessionProjector() {
    }

    static Result project(List<Event> events, Rules rules, Instant now) {
        return new Run(events, rules, now).run();
    }

    private static int rank(AttendanceEventType type) {
        return switch (type) {
            case BREAK_END -> 0;
            case WORK_STOP -> 1;
            case LIMIT_CONFIRMED, VOID -> 2;
            case WORK_START -> 3;
            case BREAK_START -> 4;
        };
    }

    private static final class Run {

        private final List<Event> events;
        private final Rules rules;
        private final Instant now;
        private final Map<UUID, Verdict> verdicts = new HashMap<>();
        private final List<MutableSession> sessions = new ArrayList<>();
        private @Nullable MutableSession open;
        private @Nullable MutableSession lastClosed;
        private boolean appliedSinceLastClose;

        Run(List<Event> events, Rules rules, Instant now) {
            this.events = events;
            this.rules = rules;
            this.now = now;
        }

        Result run() {
            List<Event> sorted = new ArrayList<>(events);
            sorted.sort(ORDER);
            Set<UUID> voidedStarts = applyVoids(sorted);
            for (Event event : sorted) {
                if (excluded(event)) {
                    verdicts.put(event.id(), new Verdict(AttendanceEventStatus.REJECTED,
                            event.gate() == EventGate.REJECT ? event.gateCode() : null, null, null));
                } else if (voidedStarts.contains(event.id())) {
                    verdicts.put(event.id(), new Verdict(AttendanceEventStatus.VOIDED, null, null, null));
                } else if (event.type() != AttendanceEventType.VOID) {
                    autoStopIfDue(event.at(), event.type());
                    apply(event);
                }
            }
            autoStopIfDue(now, null);
            MutableSession stillOpen = open;
            if (stillOpen != null && !rules.autoStopUnconfirmedAtMidnight() && !now.isBefore(dueAt(stillOpen))) {
                stillOpen.overdue = true;
            }
            return result();
        }

        private static boolean excluded(Event event) {
            return event.gate() == EventGate.REJECT || event.resolution() == ResolutionDecision.REJECT;
        }

        /** VOID events cancel the device start they name; returns the cancelled starts. */
        private Set<UUID> applyVoids(List<Event> sorted) {
            Map<UUID, Event> startsByClientId = new HashMap<>();
            for (Event event : sorted) {
                if (event.type() == AttendanceEventType.WORK_START && event.source() == EventSource.DEVICE
                        && !excluded(event)) {
                    startsByClientId.put(event.clientEventId(), event);
                }
            }
            Set<UUID> voided = new HashSet<>();
            for (Event event : sorted) {
                if (event.type() != AttendanceEventType.VOID || excluded(event)) {
                    continue;
                }
                UUID targetClientId = event.voidsClientEventId();
                Event target = targetClientId == null ? null : startsByClientId.get(targetClientId);
                if (target != null && voided.add(target.id())) {
                    verdicts.put(event.id(), applied(event, null, null));
                } else {
                    verdicts.put(event.id(), rejected(ErrorCode.ATTENDANCE_INVALID_TRANSITION));
                }
            }
            return voided;
        }

        private void apply(Event event) {
            MutableSession session = open;
            switch (event.type()) {
                case WORK_START -> {
                    if (session != null) {
                        reject(event, ErrorCode.ATTENDANCE_SESSION_ALREADY_OPEN);
                        return;
                    }
                    MutableSession started = new MutableSession(event, LocalDate.ofInstant(event.at(), rules.zone()));
                    sessions.add(started);
                    open = started;
                    markApplied(event, started);
                }
                case BREAK_START -> {
                    if (session == null || session.onBreak()) {
                        reject(event, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
                        return;
                    }
                    session.breaks.add(new MutableBreak(event.at()));
                    markApplied(event, session);
                }
                case BREAK_END -> {
                    if (session == null || !session.onBreak()) {
                        reject(event, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
                        return;
                    }
                    endBreak(session, event.at());
                    markApplied(event, session);
                }
                case WORK_STOP -> {
                    if (session == null) {
                        reject(event, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
                        return;
                    }
                    if (session.onBreak()) {
                        endBreak(session, event.at());
                    }
                    session.stopLocationStatus = event.locationStatus();
                    session.corrected |= event.corrected();
                    markApplied(event, session);
                    close(session, event.at(), SessionEndKind.STOPPED, event.id());
                }
                case LIMIT_CONFIRMED -> {
                    MutableSession reopenable = lastClosed;
                    if (session != null) {
                        session.limitConfirmed = true;
                        markApplied(event, session);
                    } else if (reopenable != null && reopenable.endKind == SessionEndKind.AUTO_STOPPED
                            && !appliedSinceLastClose) {
                        reopen(reopenable);
                        reopenable.limitConfirmed = true;
                        markApplied(event, reopenable);
                    } else {
                        reject(event, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
                    }
                }
                case VOID -> throw new IllegalStateException("VOID events are handled before the replay");
            }
        }

        private void autoStopIfDue(Instant at, @Nullable AttendanceEventType next) {
            MutableSession session = open;
            if (session == null) {
                return;
            }
            Instant due = dueAt(session);
            if (at.isBefore(due)) {
                return;
            }
            // With auto-stop disabled the session stays open until the next start needs it closed.
            if (rules.autoStopUnconfirmedAtMidnight() || next == AttendanceEventType.WORK_START) {
                if (session.onBreak()) {
                    session.breaks.getLast().end = due;
                    session.breakClosedBySystem = true;
                }
                close(session, due, SessionEndKind.AUTO_STOPPED, null);
            }
        }

        private Instant dueAt(MutableSession session) {
            Instant endOfStartDay = AutoStopRule.endOfDay(session.workDate, rules.zone());
            long worked = session.startedAt.isBefore(endOfStartDay)
                    ? SessionMath.workedSeconds(session.startedAt, endOfStartDay, session.breakPeriods(),
                    session.breakOverrideMinutes)
                    : 0;
            for (MutableSession other : sessions) {
                Instant otherEnd = other.endedAt;
                if (other != session && other.workDate.equals(session.workDate)
                        && other.endKind == SessionEndKind.STOPPED && otherEnd != null) {
                    worked += SessionMath.workedSeconds(other.startedAt, otherEnd, other.breakPeriods(),
                            other.breakOverrideMinutes);
                }
            }
            return AutoStopRule.dueAt(session.workDate, session.limitConfirmed, worked, rules.zone(),
                    rules.dailyLimitMinutes());
        }

        private void endBreak(MutableSession session, Instant at) {
            MutableBreak current = session.breaks.getLast();
            current.end = at;
            if (Duration.between(current.start, at).toSeconds() < rules.minBreakSeconds()) {
                session.breaks.removeLast();
            }
        }

        private void close(MutableSession session, Instant at, SessionEndKind kind, @Nullable UUID stopEventId) {
            session.endedAt = at;
            session.endKind = kind;
            session.stopEventId = stopEventId;
            open = null;
            lastClosed = session;
            appliedSinceLastClose = false;
        }

        private void reopen(MutableSession session) {
            session.endedAt = null;
            session.endKind = SessionEndKind.OPEN;
            session.stopEventId = null;
            if (session.breakClosedBySystem) {
                session.breaks.getLast().end = null;
                session.breakClosedBySystem = false;
            }
            open = session;
            lastClosed = null;
        }

        private void markApplied(Event event, MutableSession session) {
            Verdict verdict = applied(event, session.id, session.workDate);
            verdicts.put(event.id(), verdict);
            if (verdict.status() == AttendanceEventStatus.NEEDS_REVIEW) {
                session.needsReview = true;
            }
            appliedSinceLastClose = true;
        }

        private void reject(Event event, ErrorCode code) {
            verdicts.put(event.id(), rejected(code));
        }

        private static Verdict applied(Event event, @Nullable UUID sessionId, @Nullable LocalDate workDate) {
            boolean review = event.gate() == EventGate.REVIEW && event.resolution() != ResolutionDecision.ACCEPT;
            return new Verdict(review ? AttendanceEventStatus.NEEDS_REVIEW : AttendanceEventStatus.ACCEPTED,
                    review ? event.gateCode() : null, sessionId, workDate);
        }

        private static Verdict rejected(ErrorCode code) {
            return new Verdict(AttendanceEventStatus.REJECTED, code, null, null);
        }

        private Result result() {
            List<Session> built = new ArrayList<>();
            List<SystemStop> systemStops = new ArrayList<>();
            for (MutableSession session : sessions) {
                built.add(new Session(session.id, session.workDate, session.startedAt, session.endedAt,
                        session.endKind, session.stopEventId, session.jobSiteId, session.startLocationStatus,
                        session.stopLocationStatus, session.breakPeriods(), session.breakOverrideMinutes,
                        session.limitConfirmed, session.needsReview, session.corrected, session.overdue));
                Instant end = session.endedAt;
                if (session.endKind == SessionEndKind.AUTO_STOPPED && end != null) {
                    systemStops.add(new SystemStop(session.id, session.workDate, end));
                }
            }
            return new Result(verdicts, built, systemStops);
        }
    }

    private static final class MutableSession {

        final UUID id;
        final LocalDate workDate;
        final Instant startedAt;
        final @Nullable UUID jobSiteId;
        final @Nullable LocationStatus startLocationStatus;
        final @Nullable Integer breakOverrideMinutes;
        final List<MutableBreak> breaks = new ArrayList<>();
        @Nullable Instant endedAt;
        SessionEndKind endKind = SessionEndKind.OPEN;
        @Nullable UUID stopEventId;
        @Nullable LocationStatus stopLocationStatus;
        boolean limitConfirmed;
        boolean needsReview;
        boolean corrected;
        boolean overdue;
        boolean breakClosedBySystem;

        MutableSession(Event start, LocalDate workDate) {
            this.id = start.id();
            this.workDate = workDate;
            this.startedAt = start.at();
            this.jobSiteId = start.jobSiteId();
            this.startLocationStatus = start.locationStatus();
            this.breakOverrideMinutes = start.breakOverrideMinutes();
            this.corrected = start.corrected() || start.breakOverrideMinutes() != null;
        }

        boolean onBreak() {
            return endKind == SessionEndKind.OPEN && !breaks.isEmpty() && breaks.getLast().end == null;
        }

        List<BreakPeriod> breakPeriods() {
            return breaks.stream().map(b -> new BreakPeriod(b.start, b.end)).toList();
        }
    }

    private static final class MutableBreak {

        final Instant start;
        @Nullable Instant end;

        MutableBreak(Instant start) {
            this.start = start;
        }
    }
}
