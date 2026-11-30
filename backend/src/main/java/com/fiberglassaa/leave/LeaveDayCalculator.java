package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.ExcludedDate;
import com.fiberglassaa.leave.api.ExcludedDateReason;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.scheduling.DayOffReason;
import com.fiberglassaa.scheduling.WorkCalendar;
import com.fiberglassaa.scheduling.WorkingDays;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * Annual leave arithmetic in full days. Rules:
 * <ul>
 *   <li>Each year has an entitlement plus days carried over from the year before.</li>
 *   <li>Carried-over days can only be spent on leave days up to their expiry date, and they are spent first.
 *       After the expiry date the unused part is gone.</li>
 *   <li>Pending and approved annual days count against the balance; rejected and cancelled ones don't.</li>
 *   <li>Only paid annual days count: unpaid leave and shortfall days taken as unpaid don't.</li>
 * </ul>
 */
public final class LeaveDayCalculator {

    private LeaveDayCalculator() {
    }

    /** Entitlement and carry-over of one year, with the last day the carry-over can be spent on. */
    public record YearAllowance(int year, int entitlementDays, int carriedOverDays, LocalDate carryOverExpiresOn) {
    }

    /** Balance figures as shown on the leave overview. {@code remainingDays} can be negative after an edit. */
    public record Balance(int totalDays, int usedDays, int approvedUpcomingDays, int pendingDays, int remainingDays) {
    }

    /**
     * An allowance with the annual days already booked in its year, split at the carry-over expiry date.
     * Immutable: {@link #plus(LocalDate)} returns a new account.
     */
    public record YearAccount(YearAllowance allowance, int bookedUpToExpiry, int bookedAfterExpiry) {

        public static YearAccount of(YearAllowance allowance, Collection<LocalDate> bookedDays) {
            int upTo = 0;
            int after = 0;
            for (LocalDate day : bookedDays) {
                if (day.isAfter(allowance.carryOverExpiresOn())) {
                    after++;
                } else {
                    upTo++;
                }
            }
            return new YearAccount(allowance, upTo, after);
        }

        public YearAccount plus(LocalDate day) {
            return day.isAfter(allowance.carryOverExpiresOn())
                    ? new YearAccount(allowance, bookedUpToExpiry, bookedAfterExpiry + 1)
                    : new YearAccount(allowance, bookedUpToExpiry + 1, bookedAfterExpiry);
        }

        /** Carry-over spent by days up to the expiry date. */
        int carryOverSpent() {
            return Math.min(allowance.carriedOverDays(), bookedUpToExpiry);
        }

        /** Entitlement days spent: everything the carry-over doesn't cover. */
        int entitlementSpent() {
            return bookedUpToExpiry - carryOverSpent() + bookedAfterExpiry;
        }

        /** Whether every booked day is covered (carry-over only covers days up to its expiry date). */
        public boolean covered() {
            return entitlementSpent() <= allowance.entitlementDays();
        }

        /** Entitlement plus the carry-over that still counts on {@code today}. */
        public int totalDays(LocalDate today) {
            int carryOver = today.isAfter(allowance.carryOverExpiresOn())
                    ? carryOverSpent() : allowance.carriedOverDays();
            return allowance.entitlementDays() + carryOver;
        }

        public int remaining(LocalDate today) {
            return totalDays(today) - bookedUpToExpiry - bookedAfterExpiry;
        }
    }

    /**
     * The result of planning a new request.
     *
     * @param unpaidDays       working days the balance can't cover (annual leave only)
     * @param shortenedEndDate with a shortfall: the last working day before the first uncovered one, if any
     * @param balanceBefore    remaining days of the start date's year before the request
     * @param balanceAfter     remaining days of that year after the covered days of the request
     */
    public record Plan(List<LocalDate> workingDays, Set<LocalDate> unpaidDays, @Nullable LocalDate shortenedEndDate,
                       int balanceBefore, int balanceAfter) {

        public Plan {
            workingDays = List.copyOf(workingDays);
            unpaidDays = Set.copyOf(unpaidDays);
        }

        public int shortfallDays() {
            return unpaidDays.size();
        }
    }

    /** Working days of a range and the days left out, with the reason (weekend or public holiday). */
    public record RangeDays(List<LocalDate> workingDays, List<ExcludedDate> excludedDates) {

        public RangeDays {
            workingDays = List.copyOf(workingDays);
            excludedDates = List.copyOf(excludedDates);
        }
    }

    /**
     * Splits the inclusive range into working days and excluded dates using the employee's calendar:
     * days without a schedule target count as WEEKEND, public holidays of the employee's region as HOLIDAY.
     */
    public static RangeDays rangeDays(WorkCalendar calendar, LocalDate from, LocalDate to) {
        WorkingDays days = calendar.workingDays(from, to);
        List<ExcludedDate> excluded = days.daysOff().stream()
                .map(day -> new ExcludedDate(day.date(),
                        day.reason() == DayOffReason.HOLIDAY ? ExcludedDateReason.HOLIDAY : ExcludedDateReason.WEEKEND,
                        day.holidayName()))
                .toList();
        return new RangeDays(days.workingDays(), excluded);
    }

    /**
     * Sick leave expects a certificate from the configured sick day on, counted in calendar days
     * (1 = from the first day).
     */
    public static boolean certificateRequired(LeaveType type, LocalDate startDate, LocalDate endDate,
                                              int requiredFromDay) {
        return type == LeaveType.SICK && ChronoUnit.DAYS.between(startDate, endDate) + 1 >= requiredFromDay;
    }

    /** Hand-in deadline: the Nth working day after the sick leave ends (0 = the next working day on or after). */
    public static LocalDate certificateDueOn(WorkCalendar calendar, LocalDate endDate, int dueWorkingDays) {
        return calendar.nthWorkingDayAfter(endDate, dueWorkingDays);
    }

    /** The carry-over expiry date in the given year; a day past the end of the month means its last day. */
    public static LocalDate carryOverExpiry(int year, int month, int day) {
        YearMonth yearMonth = YearMonth.of(year, month);
        return yearMonth.atDay(Math.min(day, yearMonth.lengthOfMonth()));
    }

    /**
     * Balance of one year.
     *
     * @param bookedAnnualDays paid annual days of pending and approved requests that fall in the year
     */
    public static Balance balance(YearAllowance allowance, LocalDate today, Collection<LeaveDay> bookedAnnualDays) {
        int used = 0;
        int upcoming = 0;
        int pending = 0;
        List<LocalDate> dates = new ArrayList<>();
        for (LeaveDay day : bookedAnnualDays) {
            if (day.status() == LeaveRequestStatus.PENDING) {
                pending++;
            } else if (day.status() == LeaveRequestStatus.APPROVED) {
                if (day.date().isAfter(today)) {
                    upcoming++;
                } else {
                    used++;
                }
            } else {
                continue;
            }
            dates.add(day.date());
        }
        YearAccount account = YearAccount.of(allowance, dates);
        int total = account.totalDays(today);
        return new Balance(total, used, upcoming, pending, total - used - upcoming - pending);
    }

    /**
     * Plans a request over the given working days (in date order). Annual days are covered by the balance of
     * the year they fall in, in date order; once a day of a year is not covered, the later days of that year
     * aren't either. Other leave types don't touch the balance.
     *
     * @param accounts accounts of every year the working days fall in, with the days already booked
     */
    public static Plan plan(LeaveType type, LocalDate startDate, List<LocalDate> workingDays,
                            Map<Integer, YearAccount> accounts, LocalDate today) {
        int startYear = startDate.getYear();
        int before = account(accounts, startYear).remaining(today);
        if (type != LeaveType.ANNUAL) {
            return new Plan(workingDays, Set.of(), null, before, before);
        }
        Map<Integer, YearAccount> current = new HashMap<>(accounts);
        Set<Integer> exhaustedYears = new HashSet<>();
        Set<LocalDate> unpaid = new HashSet<>();
        LocalDate lastCoveredBeforeGap = null;
        boolean gap = false;
        for (LocalDate day : workingDays) {
            int year = day.getYear();
            YearAccount next = exhaustedYears.contains(year) ? null : account(current, year).plus(day);
            if (next != null && next.covered()) {
                current.put(year, next);
                if (!gap) {
                    lastCoveredBeforeGap = day;
                }
            } else {
                exhaustedYears.add(year);
                unpaid.add(day);
                gap = true;
            }
        }
        LocalDate shortened = unpaid.isEmpty() ? null : lastCoveredBeforeGap;
        return new Plan(workingDays, unpaid, shortened, before, account(current, startYear).remaining(today));
    }

    private static YearAccount account(Map<Integer, YearAccount> accounts, int year) {
        YearAccount account = accounts.get(year);
        if (account == null) {
            throw new IllegalArgumentException("No leave account for " + year);
        }
        return account;
    }
}
