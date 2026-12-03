package com.fiberglassaa.attendance;

import static com.fiberglassaa.attendance.api.AttendanceEventStatus.ACCEPTED;
import static com.fiberglassaa.attendance.api.AttendanceEventStatus.NEEDS_REVIEW;
import static com.fiberglassaa.attendance.api.AttendanceEventStatus.REJECTED;
import static com.fiberglassaa.attendance.api.AttendanceEventStatus.VOIDED;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.LIMIT_CONFIRMED;
import static com.fiberglassaa.attendance.api.AttendanceEventType.VOID;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.LocationStatus;
import com.fiberglassaa.attendance.api.ResolutionDecision;
import com.fiberglassaa.common.error.ErrorCode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

class SessionProjectorTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final SessionProjector.Rules RULES = new SessionProjector.Rules(BERLIN, 600, 60, true);
    private static final SessionProjector.Rules NO_AUTO_STOP = new SessionProjector.Rules(BERLIN, 600, 60, false);

    private final List<SessionProjector.Event> events = new ArrayList<>();

    @Test
    void rebuildsADayWithSeveralBreaks() {
        SessionProjector.Event start = add(WORK_START, "2026-11-24T06:58");
        add(BREAK_START, "2026-11-24T09:30");
        add(BREAK_END, "2026-11-24T09:45");
        add(BREAK_START, "2026-11-24T12:15");
        add(BREAK_END, "2026-11-24T12:45");
        SessionProjector.Event stop = add(WORK_STOP, "2026-11-24T16:35");

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertThat(result.sessions()).hasSize(1);
        SessionProjector.Session session = result.sessions().getFirst();
        assertThat(session.id()).isEqualTo(start.id());
        assertThat(session.workDate()).isEqualTo(LocalDate.of(2026, 11, 24));
        assertThat(session.endKind()).isEqualTo(SessionEndKind.STOPPED);
        assertThat(session.stopEventId()).isEqualTo(stop.id());
        assertThat(session.breaks()).hasSize(2);
        assertThat(SessionMath.minutes(SessionMath.workedSeconds(session.startedAt(), session.endedAt(),
                session.breaks(), null))).isEqualTo(8 * 60 + 52);
        assertThat(result.verdicts().values()).allSatisfy(v -> {
            assertThat(v.status()).isEqualTo(ACCEPTED);
            assertThat(v.sessionId()).isEqualTo(start.id());
        });
        assertThat(result.systemStops()).isEmpty();
    }

    @Test
    void rejectsInvalidTransitions() {
        SessionProjector.Event breakWithoutSession = add(BREAK_START, "2026-11-24T06:00");
        SessionProjector.Event stopWithoutSession = add(WORK_STOP, "2026-11-24T06:10");
        add(WORK_START, "2026-11-24T07:00");
        SessionProjector.Event secondStart = add(WORK_START, "2026-11-24T07:05");
        SessionProjector.Event resumeWithoutBreak = add(BREAK_END, "2026-11-24T08:00");
        add(BREAK_START, "2026-11-24T09:00");
        SessionProjector.Event secondBreak = add(BREAK_START, "2026-11-24T09:10");
        add(BREAK_END, "2026-11-24T09:30");
        add(WORK_STOP, "2026-11-24T15:00");
        SessionProjector.Event stopClosed = add(WORK_STOP, "2026-11-24T15:05");

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertRejected(result, breakWithoutSession, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertRejected(result, stopWithoutSession, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertRejected(result, secondStart, ErrorCode.ATTENDANCE_SESSION_ALREADY_OPEN);
        assertRejected(result, resumeWithoutBreak, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertRejected(result, secondBreak, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertRejected(result, stopClosed, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertThat(result.sessions()).singleElement()
                .satisfies(s -> assertThat(s.breaks()).containsExactly(new BreakPeriod(at("2026-11-24T09:00"),
                        at("2026-11-24T09:30"))));
    }

    @Test
    void stoppingDuringABreakEndsTheBreak() {
        add(WORK_START, "2026-11-24T07:00");
        add(BREAK_START, "2026-11-24T12:00");
        add(WORK_STOP, "2026-11-24T12:20");

        SessionProjector.Session session = project(RULES, "2026-11-24T18:00").sessions().getFirst();

        assertThat(session.endKind()).isEqualTo(SessionEndKind.STOPPED);
        assertThat(session.breaks()).containsExactly(new BreakPeriod(at("2026-11-24T12:00"), at("2026-11-24T12:20")));
    }

    @Test
    void discardsBreaksShorterThanTheMinimum() {
        add(WORK_START, "2026-11-24T07:00");
        SessionProjector.Event breakStart = add(BREAK_START, at("2026-11-24T10:00"));
        SessionProjector.Event breakEnd = add(BREAK_END, at("2026-11-24T10:00").plusSeconds(59));
        add(WORK_STOP, "2026-11-24T15:00");

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertThat(result.sessions().getFirst().breaks()).isEmpty();
        assertThat(result.verdicts().get(breakStart.id()).status()).isEqualTo(ACCEPTED);
        assertThat(result.verdicts().get(breakEnd.id()).status()).isEqualTo(ACCEPTED);
    }

    @Test
    void voidCancelsTheStartAndWhatDependedOnIt() {
        SessionProjector.Event start = add(WORK_START, "2026-11-24T07:00");
        SessionProjector.Event undo = event(VOID, at("2026-11-24T07:00").plusSeconds(3), start.clientEventId());
        events.add(undo);
        SessionProjector.Event breakStart = add(BREAK_START, "2026-11-24T09:00");
        SessionProjector.Event orphanVoid = event(VOID, at("2026-11-24T09:01"), UUID.randomUUID());
        events.add(orphanVoid);

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertThat(result.sessions()).isEmpty();
        assertThat(result.verdicts().get(start.id()).status()).isEqualTo(VOIDED);
        assertThat(result.verdicts().get(undo.id()).status()).isEqualTo(ACCEPTED);
        assertRejected(result, breakStart, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertRejected(result, orphanVoid, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
    }

    @Test
    void ordersByOccurrenceNotByArrival() {
        add(WORK_STOP, "2026-11-24T16:00");
        add(BREAK_END, "2026-11-24T12:30");
        SessionProjector.Event start = add(WORK_START, "2026-11-24T07:00");
        add(BREAK_START, "2026-11-24T12:00");
        Collections.reverse(events);

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertThat(result.verdicts().values()).allSatisfy(v -> assertThat(v.status()).isEqualTo(ACCEPTED));
        assertThat(result.sessions()).singleElement().satisfies(s -> {
            assertThat(s.id()).isEqualTo(start.id());
            assertThat(s.breaks()).hasSize(1);
        });
    }

    @Test
    void stopAndStartAtTheSameInstantAreBothValid() {
        add(WORK_START, "2026-11-24T07:00");
        SessionProjector.Event start = add(WORK_START, "2026-11-24T12:00");
        add(WORK_STOP, "2026-11-24T12:00");
        add(WORK_STOP, "2026-11-24T15:00");

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertThat(result.sessions()).hasSize(2);
        assertThat(result.verdicts().get(start.id()).status()).isEqualTo(ACCEPTED);
    }

    @Test
    void aSessionAcrossMidnightBelongsToTheDayItStarted() {
        add(WORK_START, "2026-11-24T20:00");
        add(WORK_STOP, "2026-11-25T04:00");

        SessionProjector.Session session = project(RULES, "2026-11-25T08:00").sessions().getFirst();

        assertThat(session.workDate()).isEqualTo(LocalDate.of(2026, 11, 24));
        assertThat(session.endKind()).isEqualTo(SessionEndKind.STOPPED);
    }

    @Test
    void stopsAnUnconfirmedSessionAtMidnightOnceTheLimitWasReached() {
        SessionProjector.Event start = add(WORK_START, "2026-11-26T07:05");
        add(BREAK_START, "2026-11-26T12:10");
        add(BREAK_END, "2026-11-26T12:55");

        SessionProjector.Result running = project(RULES, "2026-11-26T23:59");
        assertThat(running.sessions().getFirst().endKind()).isEqualTo(SessionEndKind.OPEN);

        SessionProjector.Result result = project(RULES, "2026-11-27T07:30");
        SessionProjector.Session session = result.sessions().getFirst();
        assertThat(session.endKind()).isEqualTo(SessionEndKind.AUTO_STOPPED);
        assertThat(session.endedAt()).isEqualTo(at("2026-11-27T00:00"));
        assertThat(result.systemStops()).containsExactly(
                new SessionProjector.SystemStop(start.id(), LocalDate.of(2026, 11, 26), at("2026-11-27T00:00")));
    }

    @Test
    void aStopAfterTheSystemStopIsRejected() {
        add(WORK_START, "2026-11-26T07:05");
        SessionProjector.Event lateStop = add(WORK_STOP, "2026-11-27T07:00");
        SessionProjector.Event nextStart = add(WORK_START, "2026-11-27T07:10");

        SessionProjector.Result result = project(RULES, "2026-11-27T08:00");

        assertRejected(result, lateStop, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertThat(result.verdicts().get(nextStart.id()).status()).isEqualTo(ACCEPTED);
        assertThat(result.sessions()).extracting(SessionProjector.Session::endKind)
                .containsExactly(SessionEndKind.AUTO_STOPPED, SessionEndKind.OPEN);
    }

    @Test
    void aRealStopBeforeMidnightReplacesTheSystemStop() {
        add(WORK_START, "2026-11-26T07:05");
        SessionProjector.Result stopped = project(RULES, "2026-11-27T07:30");
        assertThat(stopped.systemStops()).hasSize(1);

        add(WORK_STOP, "2026-11-26T16:20");
        SessionProjector.Result result = project(RULES, "2026-11-27T07:31");

        assertThat(result.systemStops()).isEmpty();
        assertThat(result.sessions().getFirst().endedAt()).isEqualTo(at("2026-11-26T16:20"));
    }

    @Test
    void limitConfirmedKeepsTheSessionOpenPastMidnight() {
        add(WORK_START, "2026-11-26T07:00");
        add(LIMIT_CONFIRMED, "2026-11-26T17:00");

        SessionProjector.Session session = project(RULES, "2026-11-27T02:00").sessions().getFirst();
        assertThat(session.endKind()).isEqualTo(SessionEndKind.OPEN);
        assertThat(session.limitConfirmed()).isTrue();

        SessionProjector.Session later = project(RULES, "2026-11-28T00:30").sessions().getFirst();
        assertThat(later.endKind()).isEqualTo(SessionEndKind.AUTO_STOPPED);
        assertThat(later.endedAt()).isEqualTo(at("2026-11-28T00:00"));
    }

    @Test
    void aLateLimitConfirmationReopensTheSession() {
        add(WORK_START, "2026-11-26T07:00");
        SessionProjector.Event confirmation = add(LIMIT_CONFIRMED, "2026-11-27T00:30");

        SessionProjector.Result result = project(RULES, "2026-11-27T01:00");

        assertThat(result.verdicts().get(confirmation.id()).status()).isEqualTo(ACCEPTED);
        assertThat(result.sessions().getFirst().endKind()).isEqualTo(SessionEndKind.OPEN);
        assertThat(result.systemStops()).isEmpty();
    }

    @Test
    void aBreakRunningAtTheSystemStopKeepsNoEnd() {
        add(WORK_START, "2026-11-27T07:05");
        add(BREAK_START, "2026-11-27T12:10");

        SessionProjector.Session session = project(RULES, "2026-11-29T08:00").sessions().getFirst();

        assertThat(session.endKind()).isEqualTo(SessionEndKind.AUTO_STOPPED);
        assertThat(session.endedAt()).isEqualTo(at("2026-11-29T00:00"));
        assertThat(session.breaks()).containsExactly(new BreakPeriod(at("2026-11-27T12:10"), null));
    }

    @Test
    void reopeningASessionStoppedDuringABreakKeepsTheBreakRunning() {
        add(WORK_START, "2026-11-26T07:00");
        add(BREAK_START, "2026-11-26T17:30");
        add(LIMIT_CONFIRMED, "2026-11-27T00:30");

        SessionProjector.Session session = project(RULES, "2026-11-27T01:00").sessions().getFirst();

        assertThat(session.endKind()).isEqualTo(SessionEndKind.OPEN);
        assertThat(session.breaks()).containsExactly(new BreakPeriod(at("2026-11-26T17:30"), null));
    }

    @Test
    void aLateNightShiftIsNotCutAtItsFirstMidnight() {
        add(WORK_START, "2026-11-26T20:00");

        assertThat(project(RULES, "2026-11-27T10:00").sessions().getFirst().endKind()).isEqualTo(SessionEndKind.OPEN);
        SessionProjector.Session session = project(RULES, "2026-11-28T00:10").sessions().getFirst();
        assertThat(session.endKind()).isEqualTo(SessionEndKind.AUTO_STOPPED);
        assertThat(session.endedAt()).isEqualTo(at("2026-11-28T00:00"));
    }

    @Test
    void earlierSessionsOfTheDayCountTowardTheLimit() {
        add(WORK_START, "2026-11-26T05:00");
        add(WORK_STOP, "2026-11-26T11:00");
        add(WORK_START, "2026-11-26T19:00");

        SessionProjector.Session evening = project(RULES, "2026-11-27T06:00").sessions().get(1);

        assertThat(evening.endKind()).isEqualTo(SessionEndKind.AUTO_STOPPED);
        assertThat(evening.endedAt()).isEqualTo(at("2026-11-27T00:00"));
    }

    @Test
    void withoutAutoStopTheSessionStaysOpenUntilTheNextStart() {
        add(WORK_START, "2026-11-26T07:00");

        SessionProjector.Session overdue = project(NO_AUTO_STOP, "2026-11-27T06:00").sessions().getFirst();
        assertThat(overdue.endKind()).isEqualTo(SessionEndKind.OPEN);
        assertThat(overdue.overdue()).isTrue();

        SessionProjector.Event nextStart = add(WORK_START, "2026-11-27T07:00");
        SessionProjector.Result result = project(NO_AUTO_STOP, "2026-11-27T08:00");
        assertThat(result.verdicts().get(nextStart.id()).status()).isEqualTo(ACCEPTED);
        assertThat(result.sessions()).extracting(SessionProjector.Session::endKind)
                .containsExactly(SessionEndKind.AUTO_STOPPED, SessionEndKind.OPEN);
        assertThat(result.sessions().get(1).overdue()).isFalse();
    }

    @Test
    void flaggedEventsCountUntilASupervisorRejectsThem() {
        SessionProjector.Event start = event(WORK_START, at("2026-11-24T07:00"), null, EventGate.REVIEW,
                ErrorCode.ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE, null);
        events.add(start);
        SessionProjector.Event stop = add(WORK_STOP, "2026-11-24T15:00");

        SessionProjector.Result flagged = project(RULES, "2026-11-24T18:00");
        assertThat(flagged.verdicts().get(start.id()).status()).isEqualTo(NEEDS_REVIEW);
        assertThat(flagged.verdicts().get(start.id()).code()).isEqualTo(ErrorCode.ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE);
        assertThat(flagged.sessions().getFirst().needsReview()).isTrue();

        events.set(0, event(WORK_START, at("2026-11-24T07:00"), null, EventGate.REVIEW,
                ErrorCode.ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE, ResolutionDecision.ACCEPT, start.id()));
        SessionProjector.Result accepted = project(RULES, "2026-11-24T18:00");
        assertThat(accepted.verdicts().get(start.id()).status()).isEqualTo(ACCEPTED);
        assertThat(accepted.sessions().getFirst().needsReview()).isFalse();

        events.set(0, event(WORK_START, at("2026-11-24T07:00"), null, EventGate.REVIEW,
                ErrorCode.ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE, ResolutionDecision.REJECT, start.id()));
        SessionProjector.Result rejected = project(RULES, "2026-11-24T18:00");
        assertThat(rejected.verdicts().get(start.id()).status()).isEqualTo(REJECTED);
        assertRejected(rejected, stop, ErrorCode.ATTENDANCE_INVALID_TRANSITION);
        assertThat(rejected.sessions()).isEmpty();
    }

    @Test
    void invalidInputIsRejectedWithItsCode() {
        SessionProjector.Event invalid = event(WORK_START, at("2026-11-24T07:00"), null, EventGate.REJECT,
                ErrorCode.VALIDATION_FAILED, null);
        events.add(invalid);

        SessionProjector.Result result = project(RULES, "2026-11-24T18:00");

        assertRejected(result, invalid, ErrorCode.VALIDATION_FAILED);
        assertThat(result.sessions()).isEmpty();
    }

    @Test
    void aCorrectedBreakTotalMarksTheSessionCorrected() {
        events.add(new SessionProjector.Event(UUID.randomUUID(), UUID.randomUUID(), EventSource.DEVICE, WORK_START,
                at("2026-11-24T07:00"), Instant.EPOCH, null, LocationStatus.CAPTURED, EventGate.ACCEPT, null, null,
                null, 45, true));
        add(WORK_STOP, "2026-11-24T16:00");

        SessionProjector.Session session = project(RULES, "2026-11-24T18:00").sessions().getFirst();

        assertThat(session.corrected()).isTrue();
        assertThat(session.breakOverrideMinutes()).isEqualTo(45);
        assertThat(session.startLocationStatus()).isEqualTo(LocationStatus.CAPTURED);
    }

    private SessionProjector.Result project(SessionProjector.Rules rules, String now) {
        return SessionProjector.project(events, rules, at(now));
    }

    private static void assertRejected(SessionProjector.Result result, SessionProjector.Event event, ErrorCode code) {
        assertThat(result.verdicts().get(event.id())).satisfies(v -> {
            assertThat(v.status()).isEqualTo(REJECTED);
            assertThat(v.code()).isEqualTo(code);
            assertThat(v.sessionId()).isNull();
        });
    }

    private SessionProjector.Event add(AttendanceEventType type, String localTime) {
        return add(type, at(localTime));
    }

    private SessionProjector.Event add(AttendanceEventType type, Instant at) {
        SessionProjector.Event event = event(type, at, null);
        events.add(event);
        return event;
    }

    private static SessionProjector.Event event(AttendanceEventType type, Instant at, @Nullable UUID voids) {
        return event(type, at, voids, EventGate.ACCEPT, null, null);
    }

    private static SessionProjector.Event event(AttendanceEventType type, Instant at, @Nullable UUID voids,
                                                EventGate gate, @Nullable ErrorCode gateCode,
                                                @Nullable ResolutionDecision resolution) {
        return event(type, at, voids, gate, gateCode, resolution, UUID.randomUUID());
    }

    private static SessionProjector.Event event(AttendanceEventType type, Instant at, @Nullable UUID voids,
                                                EventGate gate, @Nullable ErrorCode gateCode,
                                                @Nullable ResolutionDecision resolution, UUID id) {
        return new SessionProjector.Event(id, UUID.randomUUID(), EventSource.DEVICE, type, at, Instant.EPOCH, null,
                null, gate, gateCode, resolution, voids, null, false);
    }

    static Instant at(String localDateTime) {
        return LocalDateTime.parse(localDateTime).atZone(BERLIN).toInstant();
    }
}
