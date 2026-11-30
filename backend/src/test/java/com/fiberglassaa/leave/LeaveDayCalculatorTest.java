package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.leave.LeaveDayCalculator.Balance;
import com.fiberglassaa.leave.LeaveDayCalculator.Plan;
import com.fiberglassaa.leave.LeaveDayCalculator.RangeDays;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAccount;
import com.fiberglassaa.leave.LeaveDayCalculator.YearAllowance;
import com.fiberglassaa.leave.api.ExcludedDate;
import com.fiberglassaa.leave.api.ExcludedDateReason;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import com.fiberglassaa.scheduling.WorkCalendar;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class LeaveDayCalculatorTest {

    /** Saxony (DE-SN) holidays of late 2026 / early 2027 as stored by V3. */
    private static final Map<LocalDate, String> SAXONY = Map.of(
            d("2026-10-03"), "Tag der Deutschen Einheit",
            d("2026-10-31"), "Reformationstag",
            d("2026-11-18"), "Buß- und Bettag",
            d("2026-12-25"), "1. Weihnachtstag",
            d("2026-12-26"), "2. Weihnachtstag",
            d("2027-01-01"), "Neujahr");

    private static final WorkCalendar FULL_TIME = new WorkCalendar(schedule(480, 480, 480, 480, 480, 0, 0), SAXONY);

    @Nested
    class Days {

        @Test
        void christmasWeekLeavesOutTheWeekendAndHolidays() {
            RangeDays days = LeaveDayCalculator.rangeDays(FULL_TIME, d("2026-12-23"), d("2026-12-31"));

            assertThat(days.workingDays()).containsExactly(d("2026-12-23"), d("2026-12-24"), d("2026-12-28"),
                    d("2026-12-29"), d("2026-12-30"), d("2026-12-31"));
            assertThat(days.excludedDates()).containsExactly(
                    new ExcludedDate(d("2026-12-25"), ExcludedDateReason.HOLIDAY, "1. Weihnachtstag"),
                    new ExcludedDate(d("2026-12-26"), ExcludedDateReason.HOLIDAY, "2. Weihnachtstag"),
                    new ExcludedDate(d("2026-12-27"), ExcludedDateReason.WEEKEND, null));
        }

        @Test
        void bussUndBettagIsASaxonHolidayInTheMiddleOfTheWeek() {
            RangeDays days = LeaveDayCalculator.rangeDays(FULL_TIME, d("2026-11-16"), d("2026-11-20"));

            assertThat(days.workingDays()).hasSize(4).doesNotContain(d("2026-11-18"));
            assertThat(days.excludedDates()).containsExactly(
                    new ExcludedDate(d("2026-11-18"), ExcludedDateReason.HOLIDAY, "Buß- und Bettag"));
        }

        @Test
        void aHolidayOnASaturdayIsReportedAsHolidayNotWeekend() {
            RangeDays days = LeaveDayCalculator.rangeDays(FULL_TIME, d("2026-10-31"), d("2026-11-01"));

            assertThat(days.workingDays()).isEmpty();
            assertThat(days.excludedDates()).extracting(ExcludedDate::reason)
                    .containsExactly(ExcludedDateReason.HOLIDAY, ExcludedDateReason.WEEKEND);
        }

        @Test
        void aFourDayScheduleCountsOnlyItsOwnDays() {
            WorkCalendar fourDays = new WorkCalendar(schedule(600, 600, 600, 600, 0, 0, 0), SAXONY);

            assertThat(LeaveDayCalculator.rangeDays(fourDays, d("2026-12-07"), d("2026-12-13")).workingDays())
                    .containsExactly(d("2026-12-07"), d("2026-12-08"), d("2026-12-09"), d("2026-12-10"));
        }

        @Test
        void certificateIsDueOnTheNthWorkingDayAfterTheSickLeave() {
            // Sick Mon 21 – Thu 24 Dec: Christmas and the weekend push the first working day to Mon 28 Dec.
            assertThat(LeaveDayCalculator.certificateDueOn(FULL_TIME, d("2026-12-24"), 1)).isEqualTo(d("2026-12-28"));
            assertThat(LeaveDayCalculator.certificateDueOn(FULL_TIME, d("2026-12-24"), 3)).isEqualTo(d("2026-12-30"));
            assertThat(LeaveDayCalculator.certificateDueOn(FULL_TIME, d("2026-12-23"), 0)).isEqualTo(d("2026-12-23"));
        }

        @Test
        void certificateIsRequiredFromTheConfiguredSickDay() {
            assertThat(LeaveDayCalculator.certificateRequired(LeaveType.SICK, d("2026-12-01"), d("2026-12-01"), 1))
                    .isTrue();
            assertThat(LeaveDayCalculator.certificateRequired(LeaveType.SICK, d("2026-12-01"), d("2026-12-03"), 4))
                    .isFalse();
            assertThat(LeaveDayCalculator.certificateRequired(LeaveType.SICK, d("2026-12-01"), d("2026-12-04"), 4))
                    .isTrue();
            assertThat(LeaveDayCalculator.certificateRequired(LeaveType.ANNUAL, d("2026-12-01"), d("2026-12-04"), 1))
                    .isFalse();
        }
    }

    @Nested
    class Balances {

        private final YearAllowance allowance2026 = new YearAllowance(2026, 26, 2, d("2026-03-31"));

        @Test
        void overviewFiguresMatchTheDesign() {
            // "6 days of 28": 15 used, 6 planned, 1 pending.
            List<LeaveDay> days = new ArrayList<>();
            days.addAll(annual(LeaveRequestStatus.APPROVED, workingDays("2026-08-03", 10)));
            days.addAll(annual(LeaveRequestStatus.APPROVED, workingDays("2026-10-12", 5)));
            days.addAll(annual(LeaveRequestStatus.APPROVED, workingDays("2026-12-23", 6)));
            days.addAll(annual(LeaveRequestStatus.PENDING, List.of(d("2026-12-04"))));

            Balance balance = LeaveDayCalculator.balance(allowance2026, d("2026-03-01"), days);
            assertThat(balance).isEqualTo(new Balance(28, 0, 21, 1, 6));

            // After the expiry date the unused carry-over is gone: nothing was taken before 31 March.
            Balance later = LeaveDayCalculator.balance(allowance2026, d("2026-11-30"), days);
            assertThat(later).isEqualTo(new Balance(26, 15, 6, 1, 4));
        }

        @Test
        void carryOverSpentBeforeItsExpiryIsKept() {
            List<LeaveDay> days = annual(LeaveRequestStatus.APPROVED, List.of(d("2026-03-30"), d("2026-03-31"),
                    d("2026-04-01")));

            Balance balance = LeaveDayCalculator.balance(allowance2026, d("2026-06-01"), days);

            // Two carried-over days used up to 31 March, the third day comes from the entitlement.
            assertThat(balance).isEqualTo(new Balance(28, 3, 0, 0, 25));
        }

        @Test
        void partlySpentCarryOverExpires() {
            List<LeaveDay> days = annual(LeaveRequestStatus.APPROVED, List.of(d("2026-02-02")));

            assertThat(LeaveDayCalculator.balance(allowance2026, d("2026-03-31"), days).totalDays()).isEqualTo(28);
            assertThat(LeaveDayCalculator.balance(allowance2026, d("2026-04-01"), days).totalDays()).isEqualTo(27);
        }

        @Test
        void expiryDateIsClampedToTheMonth() {
            assertThat(LeaveDayCalculator.carryOverExpiry(2027, 2, 31)).isEqualTo(d("2027-02-28"));
            assertThat(LeaveDayCalculator.carryOverExpiry(2028, 2, 31)).isEqualTo(d("2028-02-29"));
            assertThat(LeaveDayCalculator.carryOverExpiry(2026, 3, 31)).isEqualTo(d("2026-03-31"));
        }
    }

    @Nested
    class Plans {

        private final LocalDate today = d("2026-11-30");

        @Test
        void shortfallOffersAShorterRangeOrUnpaidDays() {
            // "You asked for 10 working days and have 6 left": Mon 7 – Fri 18 Dec.
            YearAccount account = YearAccount.of(new YearAllowance(2026, 26, 0, d("2026-03-31")),
                    workingDays("2026-01-05", 20));
            List<LocalDate> request = LeaveDayCalculator.rangeDays(FULL_TIME, d("2026-12-07"), d("2026-12-18"))
                    .workingDays();

            Plan plan = LeaveDayCalculator.plan(LeaveType.ANNUAL, d("2026-12-07"), request, Map.of(2026, account), today);

            assertThat(plan.workingDays()).hasSize(10);
            assertThat(plan.balanceBefore()).isEqualTo(6);
            assertThat(plan.balanceAfter()).isZero();
            assertThat(plan.shortfallDays()).isEqualTo(4);
            assertThat(plan.shortenedEndDate()).isEqualTo(d("2026-12-14"));
            assertThat(plan.unpaidDays()).containsExactlyInAnyOrder(d("2026-12-15"), d("2026-12-16"), d("2026-12-17"),
                    d("2026-12-18"));
        }

        @Test
        void enoughBalanceMeansNoShortfall() {
            YearAccount account = YearAccount.of(new YearAllowance(2026, 26, 0, d("2026-03-31")), List.of());
            List<LocalDate> request = workingDays("2026-12-14", 5);

            Plan plan = LeaveDayCalculator.plan(LeaveType.ANNUAL, d("2026-12-14"), request, Map.of(2026, account), today);

            assertThat(plan.shortfallDays()).isZero();
            assertThat(plan.shortenedEndDate()).isNull();
            assertThat(plan.balanceAfter()).isEqualTo(21);
        }

        @Test
        void nothingLeftMeansNoShorterRange() {
            YearAccount account = YearAccount.of(new YearAllowance(2026, 1, 0, d("2026-03-31")),
                    List.of(d("2026-06-01")));

            Plan plan = LeaveDayCalculator.plan(LeaveType.ANNUAL, d("2026-12-14"), workingDays("2026-12-14", 2),
                    Map.of(2026, account), today);

            assertThat(plan.shortfallDays()).isEqualTo(2);
            assertThat(plan.shortenedEndDate()).isNull();
        }

        @Test
        void aRequestOverNewYearUsesEachYearsBalance() {
            YearAccount exhausted2026 = YearAccount.of(new YearAllowance(2026, 1, 0, d("2026-03-31")),
                    List.of(d("2026-06-01")));
            YearAccount fresh2027 = YearAccount.of(new YearAllowance(2027, 26, 0, d("2027-03-31")), List.of());
            List<LocalDate> request = LeaveDayCalculator.rangeDays(FULL_TIME, d("2026-12-30"), d("2027-01-05"))
                    .workingDays();

            Plan plan = LeaveDayCalculator.plan(LeaveType.ANNUAL, d("2026-12-30"), request,
                    Map.of(2026, exhausted2026, 2027, fresh2027), today);

            // New Year's Day and the weekend are not working days: Wed 30, Thu 31 Dec, Mon 4, Tue 5 Jan.
            assertThat(plan.workingDays()).hasSize(4);
            assertThat(plan.unpaidDays()).containsExactlyInAnyOrder(d("2026-12-30"), d("2026-12-31"));
            assertThat(plan.shortenedEndDate()).isNull();
        }

        @Test
        void carryOverCannotCoverDaysAfterItsExpiry() {
            // The whole entitlement is planned for the summer; 3 carried-over days are valid until 31 March.
            YearAccount account = YearAccount.of(new YearAllowance(2027, 26, 3, d("2027-03-31")),
                    workingDays("2027-06-07", 26));
            List<LocalDate> request = LeaveDayCalculator.rangeDays(FULL_TIME, d("2027-03-30"), d("2027-04-02"))
                    .workingDays();

            Plan plan = LeaveDayCalculator.plan(LeaveType.ANNUAL, d("2027-03-30"), request, Map.of(2027, account),
                    d("2027-03-01"));

            assertThat(plan.balanceBefore()).isEqualTo(3);
            assertThat(plan.unpaidDays()).containsExactlyInAnyOrder(d("2027-04-01"), d("2027-04-02"));
            assertThat(plan.shortenedEndDate()).isEqualTo(d("2027-03-31"));
            // The third carried-over day is still shown until it expires.
            assertThat(plan.balanceAfter()).isEqualTo(1);
        }

        @Test
        void otherTypesDontTouchTheBalance() {
            YearAccount account = YearAccount.of(new YearAllowance(2026, 0, 0, d("2026-03-31")), List.of());

            Plan plan = LeaveDayCalculator.plan(LeaveType.SICK, d("2026-12-14"), workingDays("2026-12-14", 3),
                    Map.of(2026, account), today);

            assertThat(plan.shortfallDays()).isZero();
            assertThat(plan.balanceBefore()).isZero();
            assertThat(plan.balanceAfter()).isZero();
        }
    }

    private static List<LeaveDay> annual(LeaveRequestStatus status, List<LocalDate> dates) {
        return dates.stream().map(date -> new LeaveDay(date, LeaveType.ANNUAL, status, true)).toList();
    }

    /** {@code count} Monday–Friday days from {@code start}, ignoring holidays. */
    private static List<LocalDate> workingDays(String start, int count) {
        List<LocalDate> result = new ArrayList<>();
        for (LocalDate date = d(start); result.size() < count; date = date.plusDays(1)) {
            if (date.getDayOfWeek() != DayOfWeek.SATURDAY && date.getDayOfWeek() != DayOfWeek.SUNDAY) {
                result.add(date);
            }
        }
        return result;
    }

    private static Map<DayOfWeek, Integer> schedule(int... minutesMondayFirst) {
        Map<DayOfWeek, Integer> result = new EnumMap<>(DayOfWeek.class);
        for (int i = 0; i < minutesMondayFirst.length; i++) {
            result.put(DayOfWeek.of(i + 1), minutesMondayFirst[i]);
        }
        return result;
    }

    private static LocalDate d(String value) {
        return LocalDate.parse(value);
    }
}
