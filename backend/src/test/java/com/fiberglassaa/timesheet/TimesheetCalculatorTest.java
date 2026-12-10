package com.fiberglassaa.timesheet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.attendance.SessionEndKind;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.attendance.api.DayKind;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.organization.api.OvertimeRule;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import com.fiberglassaa.timesheet.api.SessionFlag;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

class TimesheetCalculatorTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final UUID EMPLOYEE = UUID.randomUUID();
    private static final TimesheetCalculator.Rules DAILY = new TimesheetCalculator.Rules(
            OvertimeRule.AFTER_DAILY_TARGET, 360, 30, 540, 45, 600);
    private static final TimesheetCalculator.Rules WEEKLY = new TimesheetCalculator.Rules(
            OvertimeRule.AFTER_WEEKLY_TARGET, 360, 30, 540, 45, 600);

    private final List<SessionView> sessions = new ArrayList<>();
    private final List<LeaveEntry> leave = new ArrayList<>();
    private final Map<LocalDate, Integer> targets = new HashMap<>();
    private final Map<LocalDate, String> holidays = new HashMap<>();
    private final Set<LocalDate> pendingCorrections = new HashSet<>();

    /** Someone employed from Thursday: Monday to Wednesday have no target but stay working days, not weekend. */
    @Test
    void scheduledDaysBeforeEmploymentAreWorkdaysWithoutTarget() {
        LocalDate monday = LocalDate.of(2026, 12, 7);
        fullTimeWeek(monday);
        Set<LocalDate> scheduled = TimesheetCalculator.Input.workdaysOf(targets);
        for (int i = 0; i < 3; i++) {
            targets.put(monday.plusDays(i), 0);
        }

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(new TimesheetCalculator.Input(BERLIN,
                LocalDate.of(2026, 12, 10), at("2026-12-10T12:00"), monday, monday.plusDays(6), targets, holidays,
                sessions, leave, pendingCorrections, WEEKLY, scheduled));

        assertThat(days).extracting(TimesheetCalculator.Day::dayType).containsExactly(DayType.WORKDAY,
                DayType.WORKDAY, DayType.WORKDAY, DayType.WORKDAY, DayType.WORKDAY, DayType.WEEKEND, DayType.WEEKEND);
        assertThat(days).extracting(TimesheetCalculator.Day::kind).containsExactly(DayKind.OFF, DayKind.OFF,
                DayKind.OFF, DayKind.TODAY, DayKind.FUTURE, DayKind.OFF, DayKind.OFF);
        assertThat(days.subList(0, 3)).allSatisfy(day -> {
            assertThat(day.targetMinutes()).isZero();
            assertThat(day.statuses()).isEmpty();
        });
        assertThat(TimesheetCalculator.totals(days).targetMinutes()).isEqualTo(2 * 480);
    }

    /** Without a schedule of its own, the input treats the days with a target as the working days. */
    @Test
    void daysWithATargetAreTheWorkdaysByDefault() {
        LocalDate monday = LocalDate.of(2026, 12, 7);
        fullTimeWeek(monday);
        targets.put(monday, 0);

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(monday, monday.plusDays(6),
                "2026-12-14", "2026-12-14T08:00", WEEKLY));

        assertThat(days.getFirst().dayType()).isEqualTo(DayType.WEEKEND);
        assertThat(days.get(1).dayType()).isEqualTo(DayType.WORKDAY);
    }

    /** The drawn week KW 48: 8:27, 8:52, annual leave 8:00, missing clock-out, today working since 07:12. */
    @Test
    void computesTheDrawnWeek() {
        recordDrawnWeek();

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 11, 29), "2026-11-27", "2026-11-27T11:44", WEEKLY));

        assertThat(days).extracting(TimesheetCalculator.Day::workedMinutes)
                .containsExactly(507, 532, 0, 0, 242, 0, 0);
        assertThat(days).extracting(TimesheetCalculator.Day::kind).containsExactly(DayKind.RECORDED,
                DayKind.RECORDED, DayKind.LEAVE, DayKind.OPEN, DayKind.TODAY, DayKind.OFF, DayKind.OFF);
        assertThat(days.get(2).creditedMinutes()).isEqualTo(480);
        assertThat(days.get(3).statuses()).containsExactly(DayStatus.MISSING_CLOCK_OUT, DayStatus.INCOMPLETE);
        assertThat(days.get(3).lastEndAt()).isNull();
        assertThat(days.get(3).sessions().getFirst().flags()).containsExactly(SessionFlag.MISSING_CLOCK_OUT);
        assertThat(days.get(4).inProgress()).isTrue();
        assertThat(days.get(4).statuses()).isEmpty();
        assertThat(days.get(5).dayType()).isEqualTo(DayType.WEEKEND);

        // As drawn: "25:19 of 40:00" (plus today's 4:02 in progress), overtime 0:00.
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(days);
        assertThat(days).extracting(TimesheetCalculator.Day::overtimeMinutes).containsOnly(0);
        assertThat(totals.targetMinutes()).isEqualTo(2400);
        assertThat(totals.workedMinutes()).isEqualTo(507 + 532 + 242);
        assertThat(totals.creditedMinutes()).isEqualTo(480);
        assertThat(totals.overtimeMinutes()).isZero();
        assertThat(totals.remainingMinutes()).isEqualTo(2400 - 1281 - 480);
        assertThat(totals.workingDays()).isEqualTo(5);
        assertThat(totals.workedDays()).isEqualTo(3);
        assertThat(totals.breakMinutes()).isEqualTo(45 + 45 + 45 + 30);
    }

    @Test
    void theDrawnWeekHasOvertimeEveryDayPastItsTargetUnderTheDailyRule() {
        recordDrawnWeek();

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 11, 29), "2026-11-27", "2026-11-27T11:44", DAILY));

        assertThat(days).extracting(TimesheetCalculator.Day::overtimeMinutes).containsExactly(27, 52, 0, 0, 0, 0, 0);
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(days);
        assertThat(totals.overtimeMinutes()).isEqualTo(79);
        assertThat(totals.remainingMinutes()).isEqualTo(2400 - 1281 - 480);
    }

    @Test
    void weeklyOvertimeStartsOnTheDayTheWeekPassesItsTarget() {
        fullTimeWeek(LocalDate.of(2026, 11, 23));
        for (String day : List.of("23", "24", "25", "26", "27")) {
            stopped("2026-11-" + day + "T07:00", "2026-11-" + day + "T16:00");
        }
        stopped("2026-11-28T08:00", "2026-11-28T10:00");

        List<TimesheetCalculator.Day> weekly = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 11, 29), "2026-11-30", "2026-11-30T08:00", WEEKLY));
        List<TimesheetCalculator.Day> daily = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 11, 29), "2026-11-30", "2026-11-30T08:00", DAILY));

        // 5 x 9 h + 2 h = 47 h against 40 h: Mon-Thu stay within the target of the week, Friday passes it.
        assertThat(weekly).extracting(TimesheetCalculator.Day::overtimeMinutes)
                .containsExactly(0, 0, 0, 0, 300, 120, 0);
        assertThat(daily).extracting(TimesheetCalculator.Day::overtimeMinutes)
                .containsExactly(60, 60, 60, 60, 60, 120, 0);
        assertThat(TimesheetCalculator.totals(weekly).overtimeMinutes()).isEqualTo(420);
        assertThat(TimesheetCalculator.totals(daily).overtimeMinutes()).isEqualTo(420);
    }

    @Test
    void aWeekAcrossAMonthBoundarySplitsItsOvertimeBetweenTheMonths() {
        // Mon 28 Dec 2026 .. Sun 3 Jan 2027; New Year (Friday) has no target, so the target of the week is 32 h.
        targets.putAll(Map.of(LocalDate.of(2026, 12, 28), 480, LocalDate.of(2026, 12, 29), 480,
                LocalDate.of(2026, 12, 30), 480, LocalDate.of(2026, 12, 31), 480, LocalDate.of(2027, 1, 1), 0,
                LocalDate.of(2027, 1, 2), 0, LocalDate.of(2027, 1, 3), 0));
        holidays.put(LocalDate.of(2027, 1, 1), "Neujahr");
        stopped("2026-12-28T07:00", "2026-12-28T17:00");
        stopped("2026-12-29T07:00", "2026-12-29T15:00");
        stopped("2026-12-30T07:00", "2026-12-30T16:00");
        stopped("2026-12-31T07:00", "2026-12-31T16:00");
        stopped("2027-01-02T08:00", "2027-01-02T11:00");

        List<TimesheetCalculator.Day> weekly = TimesheetCalculator.days(input(LocalDate.of(2026, 12, 28),
                LocalDate.of(2027, 1, 3), "2027-01-04", "2027-01-04T08:00", WEEKLY));

        // Cumulative 10, 18, 27, 36 h against 32 h: 4 h on Thursday 31 Dec, then the 3 h of Saturday in January.
        assertThat(weekly).extracting(TimesheetCalculator.Day::overtimeMinutes)
                .containsExactly(0, 0, 0, 240, 0, 180, 0);
        int december = TimesheetCalculator.totals(weekly.subList(0, 4)).overtimeMinutes();
        int january = TimesheetCalculator.totals(weekly.subList(4, 7)).overtimeMinutes();
        assertThat(december).isEqualTo(240);
        assertThat(january).isEqualTo(180);
        assertThat(december + january).isEqualTo(TimesheetCalculator.totals(weekly).overtimeMinutes());
        assertThat(TimesheetCalculator.totals(weekly).overtimeMinutes()).isEqualTo(36 * 60 + 180 - 32 * 60);

        List<TimesheetCalculator.Day> daily = TimesheetCalculator.days(input(LocalDate.of(2026, 12, 28),
                LocalDate.of(2027, 1, 3), "2027-01-04", "2027-01-04T08:00", DAILY));
        assertThat(daily).extracting(TimesheetCalculator.Day::overtimeMinutes)
                .containsExactly(120, 0, 60, 60, 0, 180, 0);
    }

    @Test
    void aHolidayLowersTheTargetOfTheWeek() {
        LocalDate monday = LocalDate.of(2026, 11, 16);
        fullTimeWeek(monday);
        targets.put(LocalDate.of(2026, 11, 18), 0);
        holidays.put(LocalDate.of(2026, 11, 18), "Buß- und Bettag");
        for (String day : List.of("16", "17", "18", "19", "20")) {
            stopped("2026-11-" + day + "T07:00", "2026-11-" + day + "T15:00");
        }

        List<TimesheetCalculator.Day> weekly = TimesheetCalculator.days(input(monday, monday.plusDays(6),
                "2026-11-30", "2026-11-30T08:00", WEEKLY));
        List<TimesheetCalculator.Day> daily = TimesheetCalculator.days(input(monday, monday.plusDays(6),
                "2026-11-30", "2026-11-30T08:00", DAILY));

        // 40 h worked against 32 h: the 8 h on the holiday become overtime, counted when the week passes 32 h.
        assertThat(weekly).extracting(TimesheetCalculator.Day::overtimeMinutes).containsExactly(0, 0, 0, 0, 480, 0, 0);
        assertThat(daily).extracting(TimesheetCalculator.Day::overtimeMinutes).containsExactly(0, 0, 480, 0, 0, 0, 0);
        TimesheetCalculator.Totals totals = TimesheetCalculator.totals(weekly);
        assertThat(totals.targetMinutes()).isEqualTo(4 * 480);
        assertThat(totals.overtimeMinutes()).isEqualTo(480);
        assertThat(totals.remainingMinutes()).isZero();
    }

    @Test
    void weeklyOvertimeNeedsWholeWeeks() {
        assertThatThrownBy(() -> TimesheetCalculator.days(input(LocalDate.of(2026, 11, 24),
                LocalDate.of(2026, 11, 29), "2026-11-30", "2026-11-30T08:00", WEEKLY)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void countsRealHoursAcrossDaylightSavingChanges() {
        // 29 March 2026: clocks jump from 02:00 to 03:00 (a 23-hour day).
        stopped("2026-03-28T22:00", "2026-03-29T06:00");
        // 25 October 2026: clocks go back from 03:00 to 02:00 (a 25-hour day).
        stopped("2026-10-24T22:00", "2026-10-25T06:00");
        SessionView wholeShortDay = view(at("2026-03-29T00:00"), at("2026-03-30T00:00"), SessionEndKind.STOPPED,
                List.of(), LocalDate.of(2026, 3, 29));
        SessionView wholeLongDay = view(at("2026-10-25T00:00"), at("2026-10-26T00:00"), SessionEndKind.STOPPED,
                List.of(), LocalDate.of(2026, 10, 25));
        sessions.add(wholeShortDay);
        sessions.add(wholeLongDay);

        List<TimesheetCalculator.Day> march = TimesheetCalculator.days(input(LocalDate.of(2026, 3, 28),
                LocalDate.of(2026, 3, 29), "2026-11-30", "2026-11-30T08:00", DAILY));
        List<TimesheetCalculator.Day> october = TimesheetCalculator.days(input(LocalDate.of(2026, 10, 24),
                LocalDate.of(2026, 10, 25), "2026-11-30", "2026-11-30T08:00", DAILY));

        assertThat(march.get(0).workedMinutes()).isEqualTo(7 * 60);
        assertThat(march.get(0).sessions().getFirst().flags()).contains(SessionFlag.CROSSES_MIDNIGHT);
        assertThat(march.get(1).workedMinutes()).isEqualTo(23 * 60);
        assertThat(march.get(1).sessions().getFirst().flags()).doesNotContain(SessionFlag.CROSSES_MIDNIGHT);
        assertThat(october.get(0).workedMinutes()).isEqualTo(9 * 60);
        assertThat(october.get(1).workedMinutes()).isEqualTo(25 * 60);
    }

    @Test
    void crossingMidnightDependsOnTheEmployeesTimeZone() {
        // 23:30–00:30 in Berlin, 17:30–18:30 in New York.
        Instant start = Instant.parse("2026-11-24T22:30:00Z");
        Instant end = Instant.parse("2026-11-24T23:30:00Z");
        SessionView berlin = view(start, end, SessionEndKind.STOPPED, List.of(), LocalDate.of(2026, 11, 24));
        SessionView newYork = view(start, end, SessionEndKind.STOPPED, List.of(), LocalDate.of(2026, 11, 24));

        sessions.add(berlin);
        List<TimesheetCalculator.Day> inBerlin = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 24),
                LocalDate.of(2026, 11, 24), "2026-11-30", "2026-11-30T08:00", DAILY));
        sessions.clear();
        sessions.add(newYork);
        TimesheetCalculator.Input nyInput = new TimesheetCalculator.Input(ZoneId.of("America/New_York"),
                LocalDate.of(2026, 11, 30), at("2026-11-30T08:00"), LocalDate.of(2026, 11, 24),
                LocalDate.of(2026, 11, 24), targets, holidays, sessions, leave, pendingCorrections, DAILY);
        List<TimesheetCalculator.Day> inNewYork = TimesheetCalculator.days(nyInput);

        assertThat(inBerlin.getFirst().sessions().getFirst().flags()).contains(SessionFlag.CROSSES_MIDNIGHT);
        assertThat(inNewYork.getFirst().sessions().getFirst().flags()).doesNotContain(SessionFlag.CROSSES_MIDNIGHT);
        assertThat(inBerlin.getFirst().workedMinutes()).isEqualTo(60);
        assertThat(inNewYork.getFirst().workedMinutes()).isEqualTo(60);
    }

    @Test
    void anOpenSessionFromTheEveningCountsOnlyTowardItsStartDayAfterMidnight() {
        // Started Monday 20:33 with a break from 21:00 to 23:00, still running on Tuesday at 00:51.
        fullTimeWeek(LocalDate.of(2026, 12, 7));
        open("2026-12-07T20:33", brk("2026-12-07T21:00", "2026-12-07T23:00"));

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 12, 7),
                LocalDate.of(2026, 12, 13), "2026-12-08", "2026-12-08T00:51", WEEKLY));

        assertThat(days.get(0).workedMinutes()).isEqualTo(138);
        assertThat(days.get(0).kind()).isEqualTo(DayKind.RECORDED);
        assertThat(days.get(0).inProgress()).isTrue();
        assertThat(days.get(0).sessions().getFirst().flags()).contains(SessionFlag.CROSSES_MIDNIGHT);
        assertThat(days.get(1).workedMinutes()).isZero();
        assertThat(days.get(1).kind()).isEqualTo(DayKind.TODAY);
        assertThat(days.get(1).inProgress()).isFalse();
        assertThat(days.get(1).sessions()).isEmpty();
        assertThat(TimesheetCalculator.totals(days).workedMinutes()).isEqualTo(138);
    }

    @Test
    void aSessionStoppedAfterMidnightCountsOnlyTowardItsStartDay() {
        fullTimeWeek(LocalDate.of(2026, 12, 7));
        stopped("2026-12-07T20:33", "2026-12-08T01:00", brk("2026-12-07T21:00", "2026-12-07T23:00"));

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 12, 7),
                LocalDate.of(2026, 12, 13), "2026-12-08", "2026-12-08T09:00", WEEKLY));

        assertThat(days.get(0).workedMinutes()).isEqualTo(147);
        assertThat(days.get(0).lastEndAt()).isEqualTo(at("2026-12-08T01:00"));
        assertThat(days.get(1).workedMinutes()).isZero();
        assertThat(days.get(1).firstStartAt()).isNull();
        assertThat(TimesheetCalculator.totals(days).workedMinutes()).isEqualTo(147);
    }

    @Test
    void holidaysHaveNoTargetAndWorkOnThemIsOvertime() {
        LocalDate repentance = LocalDate.of(2026, 11, 18);
        targets.put(repentance, 0);
        holidays.put(repentance, "Buß- und Bettag");
        stopped("2026-11-18T08:00", "2026-11-18T10:00");

        TimesheetCalculator.Day day = TimesheetCalculator.days(input(repentance, repentance, "2026-11-30",
                "2026-11-30T08:00", DAILY)).getFirst();

        assertThat(day.dayType()).isEqualTo(DayType.HOLIDAY);
        assertThat(day.holidayName()).isEqualTo("Buß- und Bettag");
        assertThat(day.overtimeMinutes()).isEqualTo(120);
        assertThat(day.kind()).isEqualTo(DayKind.RECORDED);
        assertThat(day.statuses()).isEmpty();
    }

    @Test
    void onlyApprovedPaidLeaveIsCredited() {
        fullTimeWeek(LocalDate.of(2026, 11, 23));
        leave.add(new LeaveEntry(LocalDate.of(2026, 11, 23), LeaveType.UNPAID, LeaveRequestStatus.APPROVED, false));
        leave.add(new LeaveEntry(LocalDate.of(2026, 11, 24), LeaveType.ANNUAL, LeaveRequestStatus.PENDING, true));
        leave.add(new LeaveEntry(LocalDate.of(2026, 11, 25), LeaveType.SICK, LeaveRequestStatus.APPROVED, true));
        leave.add(new LeaveEntry(LocalDate.of(2026, 11, 26), LeaveType.ANNUAL, LeaveRequestStatus.REJECTED, true));
        leave.add(new LeaveEntry(LocalDate.of(2026, 12, 2), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true));
        targets.put(LocalDate.of(2026, 12, 2), 480);

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 12, 2), "2026-11-30", "2026-11-30T08:00", DAILY));

        assertThat(days.get(0).creditedMinutes()).isZero();
        assertThat(days.get(0).kind()).isEqualTo(DayKind.LEAVE);
        assertThat(days.get(0).statuses()).containsExactly(DayStatus.INCOMPLETE);
        assertThat(days.get(1).creditedMinutes()).isZero();
        assertThat(days.get(1).kind()).isEqualTo(DayKind.OPEN);
        assertThat(days.get(1).leave()).isNotNull();
        assertThat(days.get(2).creditedMinutes()).isEqualTo(480);
        assertThat(days.get(2).statuses()).isEmpty();
        assertThat(days.get(3).leave()).isNull();
        assertThat(days.getLast().kind()).isEqualTo(DayKind.LEAVE);
    }

    @Test
    void marksPendingCorrectionsReviewAndShortDays() {
        fullTimeWeek(LocalDate.of(2026, 11, 23));
        stopped("2026-11-23T07:00", "2026-11-23T12:00");
        sessions.add(view(at("2026-11-24T07:00"), at("2026-11-24T15:30"), SessionEndKind.STOPPED, List.of(),
                LocalDate.of(2026, 11, 24), true, false));
        pendingCorrections.add(LocalDate.of(2026, 11, 25));

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 23),
                LocalDate.of(2026, 11, 25), "2026-11-30", "2026-11-30T08:00", DAILY));

        assertThat(days.get(0).statuses()).containsExactly(DayStatus.INCOMPLETE);
        assertThat(days.get(0).kind()).isEqualTo(DayKind.RECORDED);
        assertThat(days.get(1).statuses()).containsExactly(DayStatus.NEEDS_REVIEW);
        assertThat(days.get(1).kind()).isEqualTo(DayKind.OPEN);
        assertThat(days.get(1).sessions().getFirst().flags()).contains(SessionFlag.NEEDS_REVIEW,
                SessionFlag.BREAK_TOO_SHORT);
        assertThat(days.get(2).statuses()).containsExactly(DayStatus.CORRECTION_PENDING, DayStatus.INCOMPLETE);
    }

    @Test
    void aGapBetweenSessionsCountsAsRestForTheBreakRule() {
        stopped("2026-11-24T07:00", "2026-11-24T12:00");
        stopped("2026-11-24T12:30", "2026-11-24T15:30");
        stopped("2026-11-25T05:00", "2026-11-25T16:30", brk("2026-11-25T12:00", "2026-11-25T12:30"));

        List<TimesheetCalculator.Day> days = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 24),
                LocalDate.of(2026, 11, 25), "2026-11-30", "2026-11-30T08:00", DAILY));

        assertThat(days.get(0).sessions()).allSatisfy(s -> assertThat(s.flags()).isEmpty());
        assertThat(days.get(1).sessions().getFirst().flags())
                .containsExactly(SessionFlag.BREAK_TOO_SHORT, SessionFlag.OVER_DAILY_LIMIT);
    }

    @Test
    void aMissingClockOutCountsOnlyBreaksThatEnded() {
        sessions.add(new SessionView(UUID.randomUUID(), EMPLOYEE, LocalDate.of(2026, 11, 27), at("2026-11-27T07:05"),
                at("2026-11-29T00:00"), SessionEndKind.AUTO_STOPPED, false, null, null, null, UUID.randomUUID(),
                List.of(brk("2026-11-27T09:00", "2026-11-27T09:15"),
                        new BreakPeriod(at("2026-11-27T12:10"), null)), null, false, true, false));

        TimesheetCalculator.Day day = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 27),
                LocalDate.of(2026, 11, 27), "2026-11-30", "2026-11-30T08:00", DAILY)).getFirst();

        assertThat(day.workedMinutes()).isZero();
        assertThat(day.breakMinutes()).isEqualTo(15);
        assertThat(day.sessions().getFirst().breakMinutes()).isEqualTo(15);
    }

    @Test
    void aCorrectedBreakTotalReplacesTheRecordedBreaks() {
        sessions.add(new SessionView(UUID.randomUUID(), EMPLOYEE, LocalDate.of(2026, 11, 24), at("2026-11-24T07:00"),
                at("2026-11-24T16:00"), SessionEndKind.STOPPED, false, null, null, null, UUID.randomUUID(),
                List.of(brk("2026-11-24T12:00", "2026-11-24T12:10")), 45, false, false, true));

        TimesheetCalculator.Day day = TimesheetCalculator.days(input(LocalDate.of(2026, 11, 24),
                LocalDate.of(2026, 11, 24), "2026-11-30", "2026-11-30T08:00", DAILY)).getFirst();

        assertThat(day.breakMinutes()).isEqualTo(45);
        assertThat(day.workedMinutes()).isEqualTo(9 * 60 - 45);
        assertThat(day.sessions().getFirst().flags()).contains(SessionFlag.CORRECTED);
    }

    @Test
    void suggestsTheMostCommonCrewClockOut() {
        Instant early = at("2026-11-26T15:50");
        Instant common = at("2026-11-26T16:20");
        Instant later = at("2026-11-26T16:30");

        assertThat(TimesheetCalculator.mostCommonClockOut(List.of(early, common, common.plusSeconds(20), later)))
                .isEqualTo(common);
        assertThat(TimesheetCalculator.mostCommonClockOut(List.of(early, later))).isEqualTo(later);
        assertThat(TimesheetCalculator.mostCommonClockOut(List.of())).isNull();
    }

    private void recordDrawnWeek() {
        fullTimeWeek(LocalDate.of(2026, 11, 23));
        stopped("2026-11-23T07:02", "2026-11-23T16:14", brk("2026-11-23T12:00", "2026-11-23T12:45"));
        stopped("2026-11-24T06:58", "2026-11-24T16:35", brk("2026-11-24T09:30", "2026-11-24T09:45"),
                brk("2026-11-24T12:15", "2026-11-24T12:45"));
        leave.add(new LeaveEntry(LocalDate.of(2026, 11, 25), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true));
        autoStopped("2026-11-26T07:05", "2026-11-27T00:00", brk("2026-11-26T12:10", "2026-11-26T12:55"));
        open("2026-11-27T07:12", brk("2026-11-27T09:30", "2026-11-27T10:00"));
    }

    private void fullTimeWeek(LocalDate monday) {
        for (int i = 0; i < 7; i++) {
            targets.put(monday.plusDays(i), i < 5 ? 480 : 0);
        }
    }

    private TimesheetCalculator.Input input(LocalDate from, LocalDate to, String today, String now,
                                            TimesheetCalculator.Rules rules) {
        return new TimesheetCalculator.Input(BERLIN, LocalDate.parse(today), at(now), from, to, targets, holidays,
                sessions, leave, pendingCorrections, rules);
    }

    private void stopped(String start, String end, BreakPeriod... breaks) {
        sessions.add(view(at(start), at(end), SessionEndKind.STOPPED, List.of(breaks), dayOf(start)));
    }

    private void autoStopped(String start, String systemStop, BreakPeriod... breaks) {
        sessions.add(view(at(start), at(systemStop), SessionEndKind.AUTO_STOPPED, List.of(breaks), dayOf(start)));
    }

    private void open(String start, BreakPeriod... breaks) {
        sessions.add(view(at(start), null, SessionEndKind.OPEN, List.of(breaks), dayOf(start)));
    }

    private static SessionView view(Instant start, @Nullable Instant end, SessionEndKind kind, List<BreakPeriod> breaks,
                                    LocalDate workDate) {
        return view(start, end, kind, breaks, workDate, false, false);
    }

    private static SessionView view(Instant start, @Nullable Instant end, SessionEndKind kind, List<BreakPeriod> breaks,
                                    LocalDate workDate, boolean needsReview, boolean corrected) {
        return new SessionView(UUID.randomUUID(), EMPLOYEE, workDate, start, end, kind, false, null, null, null,
                end == null ? null : UUID.randomUUID(), breaks, null, false, needsReview, corrected);
    }

    private static BreakPeriod brk(String start, String end) {
        return new BreakPeriod(at(start), at(end));
    }

    private static LocalDate dayOf(String localDateTime) {
        return LocalDateTime.parse(localDateTime).toLocalDate();
    }

    private static Instant at(String localDateTime) {
        return LocalDateTime.parse(localDateTime).atZone(BERLIN).toInstant();
    }
}
