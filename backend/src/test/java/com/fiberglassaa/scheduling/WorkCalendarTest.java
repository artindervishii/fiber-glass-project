package com.fiberglassaa.scheduling;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class WorkCalendarTest {

    private static final LocalDate CHRISTMAS = LocalDate.of(2026, 12, 25);
    private static final LocalDate BOXING_DAY = LocalDate.of(2026, 12, 26);
    private static final LocalDate NEW_YEAR = LocalDate.of(2027, 1, 1);

    private final WorkCalendar fullTime = new WorkCalendar(schedule(480, 480, 480, 480, 480, 0, 0),
            Map.of(CHRISTMAS, "1. Weihnachtstag", BOXING_DAY, "2. Weihnachtstag", NEW_YEAR, "Neujahr"));

    @Test
    void targetComesFromTheScheduleAndIsZeroOnHolidaysAndDaysOff() {
        assertThat(fullTime.targetMinutes(LocalDate.of(2026, 12, 21))).isEqualTo(480);
        assertThat(fullTime.targetMinutes(LocalDate.of(2026, 12, 19))).isZero();
        assertThat(fullTime.targetMinutes(CHRISTMAS)).isZero();
    }

    @Test
    void partTimeScheduleDoesNotAssumeEightHours() {
        WorkCalendar partTime = new WorkCalendar(schedule(360, 360, 0, 360, 0, 0, 0), Map.of());

        assertThat(partTime.targetMinutes(LocalDate.of(2026, 11, 23), LocalDate.of(2026, 11, 29)).values())
                .containsExactly(360, 360, 0, 360, 0, 0, 0);
        assertThat(partTime.workingDays(LocalDate.of(2026, 11, 23), LocalDate.of(2026, 11, 29)).count()).isEqualTo(3);
    }

    @Test
    void workingDaysOverChristmasExcludeWeekendsAndHolidaysWithReasons() {
        WorkingDays days = fullTime.workingDays(LocalDate.of(2026, 12, 21), NEW_YEAR);

        assertThat(days.workingDays()).containsExactly(
                LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 22), LocalDate.of(2026, 12, 23),
                LocalDate.of(2026, 12, 24), LocalDate.of(2026, 12, 28), LocalDate.of(2026, 12, 29),
                LocalDate.of(2026, 12, 30), LocalDate.of(2026, 12, 31));
        assertThat(days.daysOff()).containsExactly(
                new DayOff(CHRISTMAS, DayOffReason.HOLIDAY, "1. Weihnachtstag"),
                // A holiday on a Saturday is reported as the holiday.
                new DayOff(BOXING_DAY, DayOffReason.HOLIDAY, "2. Weihnachtstag"),
                new DayOff(LocalDate.of(2026, 12, 27), DayOffReason.WEEKEND, null),
                new DayOff(NEW_YEAR, DayOffReason.HOLIDAY, "Neujahr"));
    }

    @Test
    void nthWorkingDayAfterSkipsWeekendsAndHolidays() {
        // Sick leave ending Thursday 24 Dec: first working day after is Monday 28 Dec.
        assertThat(fullTime.nthWorkingDayAfter(LocalDate.of(2026, 12, 24), 1)).isEqualTo(LocalDate.of(2026, 12, 28));
        assertThat(fullTime.nthWorkingDayAfter(LocalDate.of(2026, 12, 24), 2)).isEqualTo(LocalDate.of(2026, 12, 29));
        assertThat(fullTime.nthWorkingDayAfter(LocalDate.of(2026, 12, 24), 0)).isEqualTo(LocalDate.of(2026, 12, 24));
        assertThat(fullTime.nthWorkingDayAfter(LocalDate.of(2026, 12, 26), 0)).isEqualTo(LocalDate.of(2026, 12, 28));
    }

    private static Map<DayOfWeek, Integer> schedule(int... minutes) {
        Map<DayOfWeek, Integer> result = new EnumMap<>(DayOfWeek.class);
        for (DayOfWeek day : DayOfWeek.values()) {
            result.put(day, minutes[day.getValue() - 1]);
        }
        return result;
    }
}
