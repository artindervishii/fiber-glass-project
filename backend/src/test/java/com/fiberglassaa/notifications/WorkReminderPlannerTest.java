package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.attendance.SessionEndKind;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.leave.EmployeeLeaveDay;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.notifications.WorkReminderPlanner.Due;
import com.fiberglassaa.notifications.WorkReminderPlanner.SentKey;
import com.fiberglassaa.scheduling.ShiftTimes;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/**
 * The reminder rules: exact minutes, already clocked in or out, follow-ups, days off, overnight shifts, daylight saving
 * time, other time zones, schedule changes, catch-up after downtime and the daily-limit check's precedence.
 */
class WorkReminderPlannerTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final UUID EMPLOYEE = UUID.randomUUID();
    /** Thursday. */
    private static final LocalDate DAY = LocalDate.of(2026, 12, 10);
    private static final int FOLLOW_UP = 15;
    private static final int DAILY_LIMIT = 600;

    /** Working days 09:00–17:00, Monday to Friday. */
    private static final Map<DayOfWeek, ShiftTimes> NINE_TO_FIVE = weekdays("09:00", "17:00");

    private final List<SessionView> sessions = new ArrayList<>();
    private Predicate<LocalDate> dayOff = day -> false;
    private Map<DayOfWeek, ShiftTimes> times = NINE_TO_FIVE;
    private ZoneId zone = BERLIN;
    private int dailyLimit = DAILY_LIMIT;
    private final Set<SentKey> sent = new HashSet<>();

    @Nested
    class ClockIn {

        @Test
        void remindsAtTheScheduledStartToTheMinuteAndNotBefore() {
            assertThat(plan("2026-12-10T08:59:59")).isEmpty();
            assertThat(plan("2026-12-10T09:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_IN, "2026-12-10T09:00"));
            assertThat(plan("2026-12-10T09:14")).containsExactly(due(DAY, WorkReminderKind.CLOCK_IN, "2026-12-10T09:00"));
        }

        @Test
        void sendsOneFollowUpAfterTheIntervalIfTheWorkerStillHasNotClockedIn() {
            assertThat(plan("2026-12-10T09:15"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_IN_FOLLOW_UP, "2026-12-10T09:15"));
            sent.add(new SentKey(DAY, WorkReminderKind.CLOCK_IN_FOLLOW_UP));
            assertThat(plan("2026-12-10T11:00")).isEmpty();
        }

        @Test
        void nothingOnceTheWorkerClockedIn() {
            sessions.add(open("2026-12-10T08:55"));
            assertThat(plan("2026-12-10T09:00")).isEmpty();
            assertThat(plan("2026-12-10T09:15")).isEmpty();
        }

        @Test
        void nothingWhenTheWorkerAlreadyWorkedThatDayAndClockedOut() {
            sessions.add(stopped("2026-12-10T06:00", "2026-12-10T08:30"));
            assertThat(plan("2026-12-10T09:00")).isEmpty();
        }

        @Test
        void nothingWhileStillWorkingFromAnEarlierDay() {
            sessions.add(open("2026-12-09T23:00"));
            assertThat(plan("2026-12-10T09:00")).isEmpty();
        }

        @Test
        void noFollowUpWhenItWouldComeAfterTheShiftEnds() {
            times = weekdays("09:00", "09:10");
            assertThat(plan("2026-12-10T09:05")).containsExactly(due(DAY, WorkReminderKind.CLOCK_IN, "2026-12-10T09:00"));
            assertThat(plan("2026-12-10T09:10")).isEmpty();
        }
    }

    @Nested
    class ClockOut {

        @Test
        void remindsAtTheScheduledEndWhileTheSessionIsOpen() {
            sessions.add(open("2026-12-10T08:58"));
            assertThat(plan("2026-12-10T16:59")).isEmpty();
            assertThat(plan("2026-12-10T17:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT, "2026-12-10T17:00"));
        }

        @Test
        void remindsDuringABreakToo() {
            sessions.add(onBreak("2026-12-10T08:58", "2026-12-10T16:50"));
            assertThat(plan("2026-12-10T17:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT, "2026-12-10T17:00"));
        }

        @Test
        void sendsOneFollowUpAfterTheIntervalIfTheSessionIsStillOpen() {
            sessions.add(open("2026-12-10T08:58"));
            sent.add(new SentKey(DAY, WorkReminderKind.CLOCK_OUT));
            assertThat(plan("2026-12-10T17:14")).isEmpty();
            assertThat(plan("2026-12-10T17:15"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT_FOLLOW_UP, "2026-12-10T17:15"));
            sent.add(new SentKey(DAY, WorkReminderKind.CLOCK_OUT_FOLLOW_UP));
            assertThat(plan("2026-12-10T18:30")).isEmpty();
        }

        @Test
        void nothingOnceTheWorkerClockedOut() {
            sessions.add(stopped("2026-12-10T08:58", "2026-12-10T16:45"));
            assertThat(plan("2026-12-10T17:00")).isEmpty();
            assertThat(plan("2026-12-10T17:15")).isEmpty();
        }

        @Test
        void nothingForASessionStartedAfterTheScheduledEnd() {
            sessions.add(stopped("2026-12-10T08:58", "2026-12-10T16:45"));
            sessions.add(open("2026-12-10T19:00"));
            assertThat(plan("2026-12-10T19:01")).isEmpty();
        }

        @Test
        void theLimitCheckWinsWhenItIsDueInTheSameMinute() {
            dailyLimit = 480;
            sessions.add(open("2026-12-10T09:00"));
            assertThat(plan("2026-12-10T17:00")).isEmpty();

            sessions.clear();
            // 7:59:30 worked at 17:00: the limit check comes within the minute.
            sessions.add(open("2026-12-10T09:00:30"));
            assertThat(plan("2026-12-10T17:00")).isEmpty();

            sessions.clear();
            sessions.add(open("2026-12-10T09:02"));
            assertThat(plan("2026-12-10T17:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT, "2026-12-10T17:00"));
        }

        @Test
        void countsTheWholeWorkDayForTheLimit() {
            dailyLimit = 480;
            sessions.add(stopped("2026-12-10T05:00", "2026-12-10T08:00"));
            sessions.add(open("2026-12-10T12:00"));
            // 3 h + 5 h = 8 h at 17:00: the limit check takes over.
            assertThat(plan("2026-12-10T17:00")).isEmpty();
        }

        @Test
        void leavesTheSessionToTheLimitFlowOnceConfirmedOrOverdue() {
            sessions.add(session("2026-12-10T08:58", null, SessionEndKind.OPEN, false, List.of(), true));
            assertThat(plan("2026-12-10T17:00")).isEmpty();

            sessions.clear();
            sessions.add(session("2026-12-10T08:58", null, SessionEndKind.OPEN, true, List.of(), false));
            assertThat(plan("2026-12-10T17:00")).isEmpty();
        }
    }

    @Nested
    class DaysOff {

        @Test
        void nothingOnAWeekdayWithoutTimes() {
            // Saturday and Sunday have no times.
            assertThat(plan("2026-12-12T09:00")).isEmpty();
            assertThat(plan("2026-12-13T09:00")).isEmpty();
        }

        @Test
        void aDayWithoutTimesInAScheduleWithTimesOnOtherDays() {
            times = new EnumMap<>(NINE_TO_FIVE);
            times.remove(DayOfWeek.THURSDAY);
            assertThat(plan("2026-12-10T09:00")).isEmpty();
            assertThat(plan("2026-12-11T09:00")).hasSize(1);
        }

        @Test
        void approvedVacationAndApprovedSickLeaveHaveNoReminders() {
            dayOff = WorkReminderPlanner.daysOff(List.of(), List.of(
                    leave(DAY, LeaveType.ANNUAL, LeaveRequestStatus.APPROVED),
                    leave(DAY.plusDays(1), LeaveType.SICK, LeaveRequestStatus.APPROVED)), day -> true);
            assertThat(plan("2026-12-10T09:00")).isEmpty();
            assertThat(plan("2026-12-11T09:00")).isEmpty();
        }

        @Test
        void pendingOrRejectedLeaveStillGetsReminders() {
            dayOff = WorkReminderPlanner.daysOff(List.of(), List.of(
                    leave(DAY, LeaveType.ANNUAL, LeaveRequestStatus.PENDING),
                    leave(DAY.plusDays(1), LeaveType.SICK, LeaveRequestStatus.REJECTED)), day -> true);
            assertThat(plan("2026-12-10T09:00")).hasSize(1);
            assertThat(plan("2026-12-11T09:00")).hasSize(1);
        }

        @Test
        void publicHolidaysAndDaysOutsideTheEmploymentHaveNoReminders() {
            LocalDate christmas = LocalDate.of(2026, 12, 25);
            dayOff = WorkReminderPlanner.daysOff(List.of(christmas), List.of(), day -> day.isBefore(DAY.plusDays(20)));
            assertThat(plan("2026-12-25T09:00")).isEmpty();
            assertThat(plan("2026-12-24T09:00")).hasSize(1);
            // Left on 2026-12-29.
            assertThat(plan("2026-12-30T09:00")).isEmpty();
        }

        @Test
        void aHolidayOnTheStartDayCoversAnOvernightShiftThatEndsTheNextDay() {
            times = weekdays("22:00", "06:00");
            sessions.add(open("2026-12-24T21:55"));
            dayOff = WorkReminderPlanner.daysOff(List.of(LocalDate.of(2026, 12, 24)), List.of(), day -> true);
            assertThat(plan("2026-12-25T06:00")).isEmpty();
        }
    }

    @Nested
    class Overnight {

        @Test
        void aShiftEndingTheNextDayBelongsToItsStartDay() {
            times = weekdays("22:00", "06:00");
            assertThat(plan("2026-12-10T22:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_IN, "2026-12-10T22:00"));
            // After midnight it is still Thursday's shift.
            assertThat(plan("2026-12-11T00:30"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_IN_FOLLOW_UP, "2026-12-10T22:15"));

            sessions.add(open("2026-12-10T21:58"));
            assertThat(plan("2026-12-11T05:59")).isEmpty();
            assertThat(plan("2026-12-11T06:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT, "2026-12-11T06:00"));
            assertThat(plan("2026-12-11T06:15"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT_FOLLOW_UP, "2026-12-11T06:15"));
        }

        @Test
        void aLateStartAfterMidnightStillGetsTheClockOutReminder() {
            times = weekdays("22:00", "06:00");
            sessions.add(open("2026-12-11T00:10"));
            assertThat(plan("2026-12-11T06:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT, "2026-12-11T06:00"));
        }

        @Test
        void fridayNightEndsOnSaturdayAlthoughSaturdayHasNoTimes() {
            times = weekdays("22:00", "06:00");
            LocalDate friday = LocalDate.of(2026, 12, 11);
            sessions.add(open("2026-12-11T22:00"));
            assertThat(plan("2026-12-12T06:00"))
                    .containsExactly(due(friday, WorkReminderKind.CLOCK_OUT, "2026-12-12T06:00"));
        }
    }

    @Nested
    class DaylightSavingTime {

        @Test
        void aStartInTheSpringForwardGapMovesForward() {
            // 2026-03-29: Berlin jumps from 02:00 to 03:00; 02:30 does not exist.
            times = Map.of(DayOfWeek.SUNDAY, shift("02:30", "10:30"));
            LocalDate sunday = LocalDate.of(2026, 3, 29);
            assertThat(planAt(Instant.parse("2026-03-29T00:59:00Z"))).isEmpty();
            assertThat(planAt(Instant.parse("2026-03-29T01:30:00Z")))
                    .containsExactly(new Due(sunday, WorkReminderKind.CLOCK_IN, Instant.parse("2026-03-29T01:30:00Z")));
            assertThat(Instant.parse("2026-03-29T01:30:00Z").atZone(BERLIN).toLocalTime()).isEqualTo(LocalTime.of(3, 30));
        }

        @Test
        void anAmbiguousAutumnTimeTakesTheEarlierOffset() {
            // 2026-10-25: Berlin falls back from 03:00 to 02:00; 02:30 happens twice.
            times = Map.of(DayOfWeek.SUNDAY, shift("02:30", "10:30"));
            LocalDate sunday = LocalDate.of(2026, 10, 25);
            assertThat(planAt(Instant.parse("2026-10-25T00:29:00Z"))).isEmpty();
            assertThat(planAt(Instant.parse("2026-10-25T00:30:00Z")))
                    .containsExactly(new Due(sunday, WorkReminderKind.CLOCK_IN, Instant.parse("2026-10-25T00:30:00Z")));
        }

        @Test
        void wallClockTimesStayTheSameAcrossBothTransitions() {
            times = Map.of(DayOfWeek.FRIDAY, shift("07:00", "15:30"), DayOfWeek.MONDAY, shift("07:00", "15:30"));
            // Winter time (UTC+1) before, summer time (UTC+2) after 2026-03-29.
            assertThat(planAt(Instant.parse("2026-03-27T06:00:00Z"))).extracting(Due::kind)
                    .containsExactly(WorkReminderKind.CLOCK_IN);
            assertThat(planAt(Instant.parse("2026-03-30T05:00:00Z"))).extracting(Due::kind)
                    .containsExactly(WorkReminderKind.CLOCK_IN);
            assertThat(planAt(Instant.parse("2026-03-30T04:59:00Z"))).isEmpty();
            // Back to winter time after 2026-10-25.
            assertThat(planAt(Instant.parse("2026-10-23T05:00:00Z"))).extracting(Due::kind)
                    .containsExactly(WorkReminderKind.CLOCK_IN);
            assertThat(planAt(Instant.parse("2026-10-26T05:59:00Z"))).isEmpty();
            assertThat(planAt(Instant.parse("2026-10-26T06:00:00Z"))).extracting(Due::kind)
                    .containsExactly(WorkReminderKind.CLOCK_IN);
        }

        @Test
        void anOvernightShiftAcrossSpringForwardEndsAtTheLocalEndTime() {
            times = Map.of(DayOfWeek.SATURDAY, shift("22:00", "06:00"));
            LocalDate saturday = LocalDate.of(2026, 3, 28);
            sessions.add(session("2026-03-28T22:00", null, SessionEndKind.OPEN, false, List.of(), false));
            // 06:00 summer time is 04:00 UTC: the night is an hour shorter.
            assertThat(planAt(Instant.parse("2026-03-29T03:59:00Z"))).isEmpty();
            assertThat(planAt(Instant.parse("2026-03-29T04:00:00Z")))
                    .containsExactly(new Due(saturday, WorkReminderKind.CLOCK_OUT, Instant.parse("2026-03-29T04:00:00Z")));
        }
    }

    @Nested
    class OtherTimeZones {

        @Test
        void usesTheEmployeesOwnTimeZoneAndCalendarDay() {
            zone = ZoneId.of("America/New_York");
            times = weekdays("22:00", "06:00");
            // 03:00 UTC on Thursday is 22:00 on Wednesday in New York.
            LocalDate wednesday = LocalDate.of(2026, 12, 9);
            assertThat(planAt(Instant.parse("2026-12-10T02:59:00Z"))).isEmpty();
            assertThat(planAt(Instant.parse("2026-12-10T03:00:00Z")))
                    .containsExactly(new Due(wednesday, WorkReminderKind.CLOCK_IN, Instant.parse("2026-12-10T03:00:00Z")));
        }

        @Test
        void aDayShiftInAsia() {
            zone = ZoneId.of("Asia/Kolkata");
            // 09:00 IST is 03:30 UTC.
            assertThat(planAt(Instant.parse("2026-12-10T03:30:00Z")))
                    .containsExactly(new Due(DAY, WorkReminderKind.CLOCK_IN, Instant.parse("2026-12-10T03:30:00Z")));
        }
    }

    @Nested
    class ScheduleChanges {

        @Test
        void aLaterStartSetBeforeTheReminderMovesIt() {
            assertThat(plan("2026-12-10T08:30")).isEmpty();
            times = weekdays("10:00", "18:00");
            assertThat(plan("2026-12-10T09:00")).isEmpty();
            assertThat(plan("2026-12-10T10:00")).containsExactly(due(DAY, WorkReminderKind.CLOCK_IN, "2026-12-10T10:00"));
        }

        @Test
        void aReminderAlreadySentThatDayIsNotSentAgainAfterAChange() {
            assertThat(plan("2026-12-10T09:00")).hasSize(1);
            sent.add(new SentKey(DAY, WorkReminderKind.CLOCK_IN));
            times = weekdays("09:05", "17:05");
            assertThat(plan("2026-12-10T09:05")).isEmpty();
        }

        @Test
        void removedTimesStopTheReminders() {
            times = Map.of();
            assertThat(plan("2026-12-10T09:00")).isEmpty();
        }
    }

    @Nested
    class CatchUp {

        @Test
        void afterDowntimeOnlyTheLatestKindIsSentWhileTheShiftRuns() {
            assertThat(plan("2026-12-10T12:00"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_IN_FOLLOW_UP, "2026-12-10T09:15"));
        }

        @Test
        void aClockInReminderIsNeverSentAfterTheShiftEnded() {
            assertThat(plan("2026-12-10T17:00")).isEmpty();
            assertThat(plan("2026-12-10T23:00")).isEmpty();
        }

        @Test
        void aMissedClockOutReminderComesAsTheLatestKindWhileTheSessionIsOpen() {
            sessions.add(open("2026-12-10T08:58"));
            assertThat(plan("2026-12-10T18:00"))
                    .containsExactly(due(DAY, WorkReminderKind.CLOCK_OUT_FOLLOW_UP, "2026-12-10T17:15"));
        }

        @Test
        void yesterdaysRemindersAreNotRepeatedToday() {
            sessions.add(stopped("2026-12-09T08:58", "2026-12-09T17:20"));
            assertThat(plan("2026-12-10T08:00")).isEmpty();
        }
    }

    // --- helpers -----------------------------------------------------------------------------------------------

    private List<Due> plan(String berlinLocal) {
        return planAt(LocalDateTime.parse(berlinLocal).atZone(zone).toInstant());
    }

    private List<Due> planAt(Instant now) {
        WorkReminderPlanner.Employee employee = new WorkReminderPlanner.Employee(zone, times, dayOff, sessions,
                FOLLOW_UP, dailyLimit);
        return WorkReminderPlanner.plan(employee, now, sent);
    }

    private Due due(LocalDate workDate, WorkReminderKind kind, String local) {
        return new Due(workDate, kind, LocalDateTime.parse(local).atZone(zone).toInstant());
    }

    private static Map<DayOfWeek, ShiftTimes> weekdays(String start, String end) {
        Map<DayOfWeek, ShiftTimes> result = new EnumMap<>(DayOfWeek.class);
        for (DayOfWeek day : List.of(DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY,
                DayOfWeek.FRIDAY)) {
            result.put(day, shift(start, end));
        }
        return result;
    }

    private static ShiftTimes shift(String start, String end) {
        return new ShiftTimes(LocalTime.parse(start), LocalTime.parse(end));
    }

    private SessionView open(String start) {
        return session(start, null, SessionEndKind.OPEN, false, List.of(), false);
    }

    private SessionView onBreak(String start, String breakStart) {
        return session(start, null, SessionEndKind.OPEN, false,
                List.of(new BreakPeriod(local(breakStart), null)), false);
    }

    private SessionView stopped(String start, String end) {
        return session(start, end, SessionEndKind.STOPPED, false, List.of(), false);
    }

    private SessionView session(String start, @Nullable String end, SessionEndKind kind, boolean overdue,
                                List<BreakPeriod> breaks, boolean limitConfirmed) {
        Instant startedAt = local(start);
        return new SessionView(UUID.randomUUID(), EMPLOYEE, startedAt.atZone(zone).toLocalDate(), startedAt,
                end == null ? null : local(end), kind, overdue, null, null, null, null, breaks, null, limitConfirmed,
                false, false);
    }

    private Instant local(String local) {
        return LocalDateTime.parse(local).atZone(zone).toInstant();
    }

    private static EmployeeLeaveDay leave(LocalDate date, LeaveType type, LeaveRequestStatus status) {
        return new EmployeeLeaveDay(EMPLOYEE, UUID.randomUUID(), date, type, status, true);
    }
}
