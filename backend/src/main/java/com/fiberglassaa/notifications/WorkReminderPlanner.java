package com.fiberglassaa.notifications;

import com.fiberglassaa.attendance.SessionMath;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.leave.EmployeeLeaveDay;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.scheduling.ShiftTimes;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * Decides which clock-in or clock-out reminder is due for one employee at one instant. Pure: no Spring, no database,
 * no clock except the {@code now} passed in.
 *
 * <ul>
 *   <li>Times come from the employee's weekly schedule as wall-clock times in the employee's time zone. A day without
 *       times gets no reminders. An end before the start ends the next day; the shift belongs to its start day, so
 *       yesterday's shift is looked at too.</li>
 *   <li>A time in a daylight-saving gap moves forward; an ambiguous autumn time takes the earlier offset.</li>
 *   <li>No reminders on days off: the caller says which (public holidays, approved leave, days outside the
 *       employment).</li>
 *   <li>Clock-in, from the start until the end: nothing once the work day has a session or while one is open
 *       (worked earlier, or still working from before). {@code CLOCK_IN}, and {@code CLOCK_IN_FOLLOW_UP} once the
 *       follow-up interval has passed (only if that is still before the end).</li>
 *   <li>Clock-out, from the end: only while a session started before the end is open (one of the work day, or of
 *       the next day for an overnight shift started late). {@code CLOCK_OUT}, then
 *       {@code CLOCK_OUT_FOLLOW_UP} after the follow-up interval. Never when the daily-limit flow owns the session:
 *       the day's work reaches the limit within this minute (the limit check wins), the worker confirmed working past
 *       the limit, or the session is overdue.</li>
 *   <li>Only the latest kind due is returned. After downtime nothing stale is sent: an earlier kind that was missed is
 *       skipped, a clock-in reminder ends with the shift, and a kind already sent (the caller's record) stays sent
 *       even when the schedule changes later that day.</li>
 * </ul>
 */
final class WorkReminderPlanner {

    /** The limit check is due "at the same minute" when the limit is reached within this window. */
    static final Duration SAME_MINUTE = Duration.ofMinutes(1);

    private WorkReminderPlanner() {
    }

    /**
     * Everything the planner needs about one employee.
     *
     * @param times             start and end of the scheduled weekdays that have them
     * @param dayOff            days without reminders (holiday, approved leave, outside the employment)
     * @param sessions          the employee's sessions of yesterday's and today's work days (local dates), and the
     *                          open session if there is one
     * @param followUpMinutes   company policy
     * @param dailyLimitMinutes company policy; the "Still working?" check
     */
    record Employee(ZoneId zone, Map<DayOfWeek, ShiftTimes> times, Predicate<LocalDate> dayOff,
                    List<SessionView> sessions, int followUpMinutes, int dailyLimitMinutes) {

        Employee {
            times = Map.copyOf(times);
            sessions = List.copyOf(sessions);
        }
    }

    /**
     * Days without reminders: public holidays of the employee's region, days of approved leave of any type (vacation,
     * sick leave, unpaid or other; pending requests still get reminders) and days outside the employment.
     */
    static Predicate<LocalDate> daysOff(Collection<LocalDate> holidays, Collection<EmployeeLeaveDay> leave,
                                        Predicate<LocalDate> employed) {
        Set<LocalDate> off = leave.stream()
                .filter(day -> day.status() == LeaveRequestStatus.APPROVED)
                .map(EmployeeLeaveDay::date)
                .collect(Collectors.toSet());
        off.addAll(holidays);
        return day -> off.contains(day) || !employed.test(day);
    }

    /** A reminder that is due now, for the work day it belongs to. */
    record Due(LocalDate workDate, WorkReminderKind kind, Instant dueAt) {
    }

    /**
     * The reminders due at {@code now}: at most one per work day (yesterday's overnight shift and today's), skipping
     * kinds in {@code sent}.
     */
    static List<Due> plan(Employee employee, Instant now, Set<SentKey> sent) {
        LocalDate today = now.atZone(employee.zone()).toLocalDate();
        List<Due> due = new ArrayList<>(2);
        for (LocalDate workDate : List.of(today.minusDays(1), today)) {
            dueOn(employee, workDate, now)
                    .filter(found -> !sent.contains(new SentKey(workDate, found.kind())))
                    .ifPresent(due::add);
        }
        return due;
    }

    /** A reminder already handled for the work day. */
    record SentKey(LocalDate workDate, WorkReminderKind kind) {
    }

    /** The latest reminder due for the shift that starts on {@code workDate}, if any. */
    static Optional<Due> dueOn(Employee employee, LocalDate workDate, Instant now) {
        ShiftTimes shift = employee.times().get(workDate.getDayOfWeek());
        if (shift == null || employee.dayOff().test(workDate)) {
            return Optional.empty();
        }
        Instant start = shift.startOn(workDate, employee.zone()).toInstant();
        Instant end = shift.endOf(workDate, employee.zone()).toInstant();
        Duration followUp = Duration.ofMinutes(employee.followUpMinutes());
        if (now.isBefore(start)) {
            return Optional.empty();
        }
        if (now.isBefore(end)) {
            return clockIn(employee, workDate, now, start, end, followUp);
        }
        return clockOut(employee, workDate, now, end, followUp);
    }

    private static Optional<Due> clockIn(Employee employee, LocalDate workDate, Instant now, Instant start,
                                         Instant end, Duration followUp) {
        boolean started = employee.sessions().stream()
                .anyMatch(session -> session.workDate().equals(workDate) || session.open());
        if (started) {
            return Optional.empty();
        }
        Instant followUpAt = start.plus(followUp);
        if (!now.isBefore(followUpAt) && followUpAt.isBefore(end)) {
            return Optional.of(new Due(workDate, WorkReminderKind.CLOCK_IN_FOLLOW_UP, followUpAt));
        }
        return Optional.of(new Due(workDate, WorkReminderKind.CLOCK_IN, start));
    }

    private static Optional<Due> clockOut(Employee employee, LocalDate workDate, Instant now, Instant end,
                                          Duration followUp) {
        Optional<SessionView> open = employee.sessions().stream()
                .filter(SessionView::open)
                .filter(session -> session.startedAt().isBefore(end))
                .filter(session -> session.workDate().equals(workDate) || session.workDate().equals(workDate.plusDays(1)))
                .findFirst();
        if (open.isEmpty()) {
            return Optional.empty();
        }
        SessionView session = open.get();
        if (session.limitConfirmed() || session.overdue() || limitCheckDue(employee, session, now)) {
            return Optional.empty();
        }
        Instant followUpAt = end.plus(followUp);
        if (!now.isBefore(followUpAt)) {
            return Optional.of(new Due(workDate, WorkReminderKind.CLOCK_OUT_FOLLOW_UP, followUpAt));
        }
        return Optional.of(new Due(workDate, WorkReminderKind.CLOCK_OUT, end));
    }

    /** The open session's work day reaches the daily limit now or within the minute: the limit check wins. */
    private static boolean limitCheckDue(Employee employee, SessionView open, Instant now) {
        Instant asOf = now.plus(SAME_MINUTE);
        long worked = employee.sessions().stream()
                .filter(session -> session.workDate().equals(open.workDate()))
                .mapToLong(session -> SessionMath.workedSeconds(session, asOf))
                .sum();
        return worked >= employee.dailyLimitMinutes() * 60L;
    }
}
