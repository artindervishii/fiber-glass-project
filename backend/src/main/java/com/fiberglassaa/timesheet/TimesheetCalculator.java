package com.fiberglassaa.timesheet;

import com.fiberglassaa.attendance.SessionMath;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.DayKind;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.organization.AttendancePolicy;
import com.fiberglassaa.organization.api.OvertimeRule;
import com.fiberglassaa.timesheet.api.DayStatus;
import com.fiberglassaa.timesheet.api.DayType;
import com.fiberglassaa.timesheet.api.SessionFlag;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * Working-hour calculations for days and periods. Pure: fed with sessions, targets, holidays, leave days
 * and pending corrections, it never reads the database or the clock.
 *
 * <ul>
 *   <li>A session counts toward the day it started; worked = span − breaks (or the corrected break total).</li>
 *   <li>A missing clock-out counts nothing until fixed; an open session counts up to {@code now}.</li>
 *   <li>Approved paid leave is credited at the day's target; unpaid or pending leave is not.</li>
 *   <li>Overtime follows the company rule. AFTER_DAILY_TARGET: a day's overtime is what it has beyond its own
 *       target. AFTER_WEEKLY_TARGET: overtime is what the ISO week has beyond the week's target (the sum of its
 *       day targets, so holidays lower it), attributed to the day on which the week passes its target:
 *       max(0, cumulative Mon..day − week target) − overtime of the earlier days of that week. Every period total
 *       is a sum of day values, so weeks that cross a month boundary split cleanly between the months.</li>
 *   <li>Remaining is max(0, target − worked − credited) of the period.</li>
 * </ul>
 */
public final class TimesheetCalculator {

    public record Rules(OvertimeRule overtimeRule, int breakAfterMinutes, int breakRequiredMinutes,
                        int extendedBreakAfterMinutes, int extendedBreakRequiredMinutes, int dailyLimitMinutes) {

        public static Rules of(AttendancePolicy policy) {
            return new Rules(policy.overtimeRule(), policy.breakAfterMinutes(), policy.breakRequiredMinutes(),
                    policy.extendedBreakAfterMinutes(), policy.extendedBreakRequiredMinutes(),
                    policy.dailyLimitMinutes());
        }
    }

    /**
     * @param targets                target minutes per date (0 or absent: no target)
     * @param holidays               public holiday names per date
     * @param sessions               sessions whose work day is in the range
     * @param pendingCorrectionDates dates with a pending correction request
     * @param scheduledWorkdays      dates the work schedule has as working days, whether or not they carry a target
     *                               (a day before the first day of employment has none but is still no weekend)
     */
    public record Input(ZoneId zone, LocalDate today, Instant now, LocalDate from, LocalDate to,
                        Map<LocalDate, Integer> targets, Map<LocalDate, String> holidays, List<SessionView> sessions,
                        List<LeaveEntry> leave, Set<LocalDate> pendingCorrectionDates, Rules rules,
                        Set<LocalDate> scheduledWorkdays) {

        /** Every day with a target is a scheduled working day, and only those. */
        public Input(ZoneId zone, LocalDate today, Instant now, LocalDate from, LocalDate to,
                     Map<LocalDate, Integer> targets, Map<LocalDate, String> holidays, List<SessionView> sessions,
                     List<LeaveEntry> leave, Set<LocalDate> pendingCorrectionDates, Rules rules) {
            this(zone, today, now, from, to, targets, holidays, sessions, leave, pendingCorrectionDates, rules,
                    workdaysOf(targets));
        }

        /** The dates with a positive target. */
        public static Set<LocalDate> workdaysOf(Map<LocalDate, Integer> targets) {
            Set<LocalDate> workdays = new HashSet<>();
            targets.forEach((date, minutes) -> {
                if (minutes != null && minutes > 0) {
                    workdays.add(date);
                }
            });
            return Set.copyOf(workdays);
        }
    }

    public record SessionResult(SessionView session, int workedMinutes, int breakMinutes, List<SessionFlag> flags) {
    }

    public record Day(LocalDate date, DayType dayType, DayKind kind, @Nullable String holidayName,
                      @Nullable LeaveEntry leave, @Nullable Instant firstStartAt, @Nullable Instant lastEndAt,
                      boolean inProgress, int workedMinutes, int creditedMinutes, int breakMinutes, int targetMinutes,
                      int overtimeMinutes, List<DayStatus> statuses, List<SessionResult> sessions) {

        public boolean hasMissingClockOut() {
            return statuses.contains(DayStatus.MISSING_CLOCK_OUT);
        }

        Day withOvertime(int minutes) {
            return new Day(date, dayType, kind, holidayName, leave, firstStartAt, lastEndAt, inProgress, workedMinutes,
                    creditedMinutes, breakMinutes, targetMinutes, minutes, statuses, sessions);
        }
    }

    public record Totals(int targetMinutes, int workedMinutes, int creditedMinutes, int breakMinutes,
                         int overtimeMinutes, int remainingMinutes, int workingDays, int workedDays) {
    }

    /**
     * What needs attention in a period.
     *
     * @param missingMinutes shortfall of the days already over: per past workday (not in progress)
     *                       max(0, target − worked − credited); future days and today are not missing yet
     * @param openIssueDays  days with a missing clock-out or an event waiting for review
     */
    public record PeriodChecks(int missingMinutes, int openIssueDays, int missingClockOutDays,
                               int correctionPendingDays, int needsReviewDays, int incompleteDays) {
    }

    private TimesheetCalculator() {
    }

    /**
     * One entry per date from {@code input.from()} to {@code input.to()}. With AFTER_WEEKLY_TARGET the range
     * must consist of whole ISO weeks (Monday to Sunday); callers slice the days they show.
     */
    public static List<Day> days(Input input) {
        boolean weekly = input.rules().overtimeRule() == OvertimeRule.AFTER_WEEKLY_TARGET;
        if (weekly && (input.from().getDayOfWeek() != DayOfWeek.MONDAY
                || input.to().getDayOfWeek() != DayOfWeek.SUNDAY)) {
            throw new IllegalArgumentException("Weekly overtime needs whole ISO weeks, got " + input.from() + ".."
                    + input.to());
        }
        Map<LocalDate, List<SessionView>> sessionsByDay = new HashMap<>();
        input.sessions().stream()
                .sorted(Comparator.comparing(SessionView::startedAt))
                .forEach(session -> sessionsByDay.computeIfAbsent(session.workDate(), d -> new ArrayList<>()).add(session));
        Map<LocalDate, LeaveEntry> leaveByDay = new HashMap<>();
        for (LeaveEntry entry : input.leave()) {
            if (entry.status() != LeaveRequestStatus.APPROVED && entry.status() != LeaveRequestStatus.PENDING) {
                continue;
            }
            leaveByDay.merge(entry.date(), entry, (a, b) -> a.status() == LeaveRequestStatus.APPROVED ? a : b);
        }
        List<Day> days = new ArrayList<>();
        for (LocalDate date = input.from(); !date.isAfter(input.to()); date = date.plusDays(1)) {
            days.add(day(input, date, sessionsByDay.getOrDefault(date, List.of()), leaveByDay.get(date)));
        }
        return weekly ? attributeWeeklyOvertime(days) : days;
    }

    /**
     * The statutory break for a day's worked minutes: the longest break whose threshold the work exceeds, 0 below
     * the first threshold.
     */
    public static int requiredBreakMinutes(int workedMinutes, Rules rules) {
        int required = 0;
        if (workedMinutes > rules.breakAfterMinutes()) {
            required = rules.breakRequiredMinutes();
        }
        if (workedMinutes > rules.extendedBreakAfterMinutes()) {
            required = Math.max(required, rules.extendedBreakRequiredMinutes());
        }
        return required;
    }

    /** The rest the break rule counts on a day: its sessions' breaks plus the gaps between them. */
    public static int restMinutes(Day day, Instant asOf) {
        return SessionMath.minutes(SessionMath.restSeconds(
                day.sessions().stream().map(SessionResult::session).toList(), asOf));
    }

    /** Totals of the given days; overtime is the sum of the days' overtime under the rule they were computed with. */
    public static Totals totals(List<Day> days) {
        int target = 0;
        int worked = 0;
        int credited = 0;
        int breaks = 0;
        int workingDays = 0;
        int workedDays = 0;
        for (Day day : days) {
            target += day.targetMinutes();
            worked += day.workedMinutes();
            credited += day.creditedMinutes();
            breaks += day.breakMinutes();
            if (day.targetMinutes() > 0) {
                workingDays++;
                if (!day.inProgress() && (day.workedMinutes() > 0 || day.creditedMinutes() > 0)) {
                    workedDays++;
                }
            }
        }
        int overtime = days.stream().mapToInt(Day::overtimeMinutes).sum();
        return new Totals(target, worked, credited, breaks, overtime, Math.max(0, target - worked - credited),
                workingDays, workedDays);
    }

    /** Shortfall and status counts of the given days; {@code today} is the employee's current calendar day. */
    public static PeriodChecks checks(List<Day> days, LocalDate today) {
        int missing = 0;
        int openIssues = 0;
        int missingClockOut = 0;
        int correctionPending = 0;
        int needsReview = 0;
        int incomplete = 0;
        for (Day day : days) {
            if (day.date().isBefore(today) && !day.inProgress() && day.targetMinutes() > 0) {
                missing += Math.max(0, day.targetMinutes() - day.workedMinutes() - day.creditedMinutes());
            }
            List<DayStatus> statuses = day.statuses();
            if (statuses.contains(DayStatus.MISSING_CLOCK_OUT) || statuses.contains(DayStatus.NEEDS_REVIEW)) {
                openIssues++;
            }
            missingClockOut += statuses.contains(DayStatus.MISSING_CLOCK_OUT) ? 1 : 0;
            correctionPending += statuses.contains(DayStatus.CORRECTION_PENDING) ? 1 : 0;
            needsReview += statuses.contains(DayStatus.NEEDS_REVIEW) ? 1 : 0;
            incomplete += statuses.contains(DayStatus.INCOMPLETE) ? 1 : 0;
        }
        return new PeriodChecks(missing, openIssues, missingClockOut, correctionPending, needsReview, incomplete);
    }

    /** Replaces the daily overtime of each day by its share of the week's overtime (days are whole weeks). */
    private static List<Day> attributeWeeklyOvertime(List<Day> days) {
        List<Day> result = new ArrayList<>(days.size());
        for (int weekStart = 0; weekStart < days.size(); weekStart += 7) {
            List<Day> week = days.subList(weekStart, weekStart + 7);
            int weekTarget = week.stream().mapToInt(Day::targetMinutes).sum();
            int cumulative = 0;
            int attributed = 0;
            for (Day day : week) {
                cumulative += day.workedMinutes() + day.creditedMinutes();
                int overtimeSoFar = Math.max(0, cumulative - weekTarget);
                result.add(day.withOvertime(overtimeSoFar - attributed));
                attributed = overtimeSoFar;
            }
        }
        return result;
    }

    private static Day day(Input input, LocalDate date, List<SessionView> sessions, @Nullable LeaveEntry leave) {
        Rules rules = input.rules();
        int target = Math.max(0, input.targets().getOrDefault(date, 0));
        String holiday = input.holidays().get(date);
        // The type comes from the calendar: a working day without a target (before employment) is no weekend.
        boolean workday = target > 0 || input.scheduledWorkdays().contains(date);
        DayType dayType = holiday != null ? DayType.HOLIDAY : workday ? DayType.WORKDAY : DayType.WEEKEND;
        boolean approvedLeave = leave != null && leave.status() == LeaveRequestStatus.APPROVED;
        int credited = approvedLeave && leave.paid() ? target : 0;

        int worked = 0;
        int breaks = 0;
        boolean inProgress = false;
        boolean missing = false;
        boolean review = false;
        Instant firstStart = null;
        for (SessionView session : sessions) {
            worked += SessionMath.workedMinutes(session, input.now());
            breaks += SessionMath.breakMinutes(session, input.now());
            inProgress |= session.open() && !session.overdue();
            missing |= session.missingClockOut();
            review |= session.needsReview();
            if (firstStart == null || session.startedAt().isBefore(firstStart)) {
                firstStart = session.startedAt();
            }
        }
        Instant lastEnd = sessions.isEmpty() ? null : sessions.getLast().clockOutAt();
        int rest = SessionMath.minutes(SessionMath.restSeconds(sessions, input.now()));
        boolean breakTooShort = !inProgress && rest < requiredBreakMinutes(worked, rules);
        boolean overLimit = worked > rules.dailyLimitMinutes();

        List<SessionResult> results = new ArrayList<>();
        for (SessionView session : sessions) {
            results.add(new SessionResult(session, SessionMath.workedMinutes(session, input.now()),
                    SessionMath.breakMinutes(session, input.now()),
                    sessionFlags(session, input, breakTooShort, overLimit)));
        }

        boolean correctionPending = input.pendingCorrectionDates().contains(date);
        boolean past = date.isBefore(input.today());
        List<DayStatus> statuses = new ArrayList<>();
        if (missing) {
            statuses.add(DayStatus.MISSING_CLOCK_OUT);
        }
        if (correctionPending) {
            statuses.add(DayStatus.CORRECTION_PENDING);
        }
        if (review) {
            statuses.add(DayStatus.NEEDS_REVIEW);
        }
        if (past && !inProgress && (missing || (target > 0 && worked + credited < target))) {
            statuses.add(DayStatus.INCOMPLETE);
        }

        DayKind kind = kind(date, input.today(), target, worked, approvedLeave, missing || review || correctionPending);
        int overtime = Math.max(0, worked + credited - target);
        return new Day(date, dayType, kind, holiday, leave, firstStart, lastEnd, inProgress, worked, credited, breaks,
                target, overtime, List.copyOf(statuses), List.copyOf(results));
    }

    private static DayKind kind(LocalDate date, LocalDate today, int target, int worked, boolean approvedLeave,
                                boolean problem) {
        if (date.equals(today)) {
            return DayKind.TODAY;
        }
        if (date.isAfter(today)) {
            if (approvedLeave) {
                return DayKind.LEAVE;
            }
            return target == 0 ? DayKind.OFF : DayKind.FUTURE;
        }
        if (problem) {
            return DayKind.OPEN;
        }
        if (approvedLeave) {
            return DayKind.LEAVE;
        }
        if (worked > 0) {
            return DayKind.RECORDED;
        }
        return target == 0 ? DayKind.OFF : DayKind.OPEN;
    }

    private static List<SessionFlag> sessionFlags(SessionView session, Input input, boolean breakTooShort,
                                                  boolean overLimit) {
        List<SessionFlag> flags = new ArrayList<>();
        if (session.corrected()) {
            flags.add(SessionFlag.CORRECTED);
        }
        if (!session.missingClockOut() && crossesMidnight(session, input)) {
            flags.add(SessionFlag.CROSSES_MIDNIGHT);
        }
        if (breakTooShort && !session.missingClockOut()) {
            flags.add(SessionFlag.BREAK_TOO_SHORT);
        }
        if (overLimit && !session.missingClockOut()) {
            flags.add(SessionFlag.OVER_DAILY_LIMIT);
        }
        if (session.needsReview()) {
            flags.add(SessionFlag.NEEDS_REVIEW);
        }
        if (session.missingClockOut()) {
            flags.add(SessionFlag.MISSING_CLOCK_OUT);
        }
        return flags;
    }

    /** Ends (or, while open, runs) on a later calendar day than it started; ending exactly at midnight does not count. */
    private static boolean crossesMidnight(SessionView session, Input input) {
        LocalDateTime end = LocalDateTime.ofInstant(SessionMath.until(session, input.now()), input.zone());
        LocalDate lastDay = end.toLocalTime().equals(LocalTime.MIDNIGHT) ? end.toLocalDate().minusDays(1)
                : end.toLocalDate();
        return lastDay.isAfter(session.workDate());
    }

    /** Most frequent clock-out minute; on a tie the latest. Null when there is none. */
    public static @Nullable Instant mostCommonClockOut(List<Instant> clockOuts) {
        Map<Instant, Integer> counts = new HashMap<>();
        for (Instant clockOut : clockOuts) {
            counts.merge(clockOut.truncatedTo(ChronoUnit.MINUTES), 1, Integer::sum);
        }
        return counts.entrySet().stream()
                .max(Map.Entry.<Instant, Integer>comparingByValue().thenComparing(Map.Entry.comparingByKey()))
                .map(Map.Entry::getKey)
                .orElse(null);
    }
}
