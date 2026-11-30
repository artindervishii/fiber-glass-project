package com.fiberglassaa.scheduling;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.common.error.ApiException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class WorkCalendarServiceTest {

    @Autowired
    WorkCalendarService calendar;

    @Autowired
    TestData data;

    @Test
    void saxonHolidayHasNoTargetForAFullTimeEmployee() {
        UUID employee = data.employee(TestData.unique("CAL-1"));

        assertThat(calendar.targetMinutes(employee, LocalDate.of(2026, 11, 17))).isEqualTo(480);
        // Buß- und Bettag is a holiday in Saxony only.
        assertThat(calendar.targetMinutes(employee, LocalDate.of(2026, 11, 18))).isZero();
        assertThat(calendar.targetMinutes(employee, LocalDate.of(2026, 11, 21))).isZero();
    }

    @Test
    void regionDecidesWhichHolidaysApply() {
        UUID elsewhere = data.employee(TestData.unique("CAL-2"), TestData.DEFAULT_SCHEDULE, "DE-BY", true);

        assertThat(calendar.targetMinutes(elsewhere, LocalDate.of(2026, 11, 18))).isEqualTo(480);
    }

    @Test
    void monthTargetUsesTheEmployeesOwnSchedule() {
        UUID schedule = data.schedule(TestData.unique("Part time 30 h"), 360, 360, 360, 360, 360, 0, 0);
        UUID employee = data.employee(TestData.unique("CAL-3"), schedule, "DE-SN", true);

        int novemberTarget = calendar.targetMinutes(employee, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30))
                .values().stream().mapToInt(Integer::intValue).sum();

        // 21 weekdays minus Buß- und Bettag = 20 working days of 6 h.
        assertThat(novemberTarget).isEqualTo(20 * 360);
        assertThat(calendar.scheduleOfEmployee(employee).weeklyMinutes()).isEqualTo(1800);
        assertThat(calendar.scheduleOfEmployee(employee).workDays())
                .containsExactly(DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY,
                        DayOfWeek.FRIDAY);
    }

    @Test
    void workingDaysAndHolidaysForARange() {
        UUID employee = data.employee(TestData.unique("CAL-4"));

        WorkingDays days = calendar.workingDays(employee, LocalDate.of(2026, 12, 21), LocalDate.of(2027, 1, 1));

        assertThat(days.count()).isEqualTo(8);
        assertThat(calendar.holidays("DE-SN", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .extracting(Holiday::name).containsExactly("1. Weihnachtstag", "2. Weihnachtstag");
    }

    @Test
    void rejectsInvertedOrHugeRanges() {
        UUID employee = data.employee(TestData.unique("CAL-5"));

        assertThatThrownBy(() -> calendar.workingDays(employee, LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 1)))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> calendar.workingDays(employee, LocalDate.of(2026, 1, 1), LocalDate.of(2028, 1, 1)))
                .isInstanceOf(ApiException.class);
    }
}
