package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportScheduleFrequency;
import com.fiberglassaa.reports.api.ReportSchedulePeriod;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ScheduleCalendarTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final LocalTime SIX = LocalTime.of(6, 0);

    @Test
    void dailyRunsAreTheNextTimeOfDayStrictlyAfterNow() {
        assertThat(next(ReportScheduleFrequency.DAILY, null, null, "2026-11-27T05:59:59Z"))
                .isEqualTo("2026-11-28T05:00:00Z");
        assertThat(next(ReportScheduleFrequency.DAILY, null, null, "2026-11-27T04:59:59Z"))
                .isEqualTo("2026-11-27T05:00:00Z");
        // Exactly at the run time the next run is tomorrow, so a run is never queued twice.
        assertThat(next(ReportScheduleFrequency.DAILY, null, null, "2026-11-27T05:00:00Z"))
                .isEqualTo("2026-11-28T05:00:00Z");
    }

    @Test
    void weeklyAndMonthlyRunsFollowTheirDayInTheCompanyZone() {
        // Friday 27 Nov 2026 → Monday 30 Nov, 06:00 Berlin (UTC+1).
        assertThat(next(ReportScheduleFrequency.WEEKLY, DayOfWeek.MONDAY, null, "2026-11-27T10:44:00Z"))
                .isEqualTo("2026-11-30T05:00:00Z");
        assertThat(next(ReportScheduleFrequency.WEEKLY, DayOfWeek.FRIDAY, null, "2026-11-27T10:44:00Z"))
                .isEqualTo("2026-12-04T05:00:00Z");
        assertThat(next(ReportScheduleFrequency.MONTHLY, null, 1, "2026-11-27T10:44:00Z"))
                .isEqualTo("2026-12-01T05:00:00Z");
        assertThat(next(ReportScheduleFrequency.MONTHLY, null, 28, "2026-11-27T10:44:00Z"))
                .isEqualTo("2026-11-28T05:00:00Z");
        // Summer time: 06:00 Berlin is 04:00 UTC.
        assertThat(next(ReportScheduleFrequency.MONTHLY, null, 1, "2027-06-15T12:00:00Z"))
                .isEqualTo("2027-07-01T04:00:00Z");
    }

    @Test
    void aTimeInTheSpringGapRunsRightAfterIt() {
        Instant run = ScheduleCalendar.nextRun(ReportScheduleFrequency.DAILY, null, null, LocalTime.of(2, 30), BERLIN,
                Instant.parse("2027-03-27T12:00:00Z"));
        // 28 Mar 2027 02:30 does not exist in Berlin; the run is at 03:30 CEST (01:30 UTC).
        assertThat(run).isEqualTo("2027-03-28T01:30:00Z");
    }

    @Test
    void periodsAreTheCompleteDayWeekMonthOrYearBeforeTheRunDate() {
        UUID employee = UUID.randomUUID();
        ReportParameters stored = new ReportParameters(null, null, null, employee, null, null, null, null, null, null,
                null);
        LocalDate monday = LocalDate.parse("2026-11-30");

        ReportParameters day = ScheduleCalendar.resolve(stored, ReportSchedulePeriod.PREVIOUS_DAY, monday);
        assertThat(day.from()).isEqualTo("2026-11-29");
        assertThat(day.to()).isEqualTo("2026-11-29");
        assertThat(day.employeeId()).isEqualTo(employee);

        ReportParameters week = ScheduleCalendar.resolve(stored, ReportSchedulePeriod.PREVIOUS_WEEK,
                LocalDate.parse("2026-12-02"));
        assertThat(week.from()).isEqualTo("2026-11-23");
        assertThat(week.to()).isEqualTo("2026-11-29");

        ReportParameters month = ScheduleCalendar.resolve(stored, ReportSchedulePeriod.PREVIOUS_MONTH,
                LocalDate.parse("2027-03-01"));
        assertThat(month.from()).isEqualTo("2027-02-01");
        assertThat(month.to()).isEqualTo("2027-02-28");

        assertThat(ScheduleCalendar.resolve(stored, ReportSchedulePeriod.CURRENT_YEAR, monday).year()).isEqualTo(2026);
        ReportParameters previousYear = ScheduleCalendar.resolve(stored, ReportSchedulePeriod.PREVIOUS_YEAR, monday);
        assertThat(previousYear.year()).isEqualTo(2025);
        assertThat(previousYear.from()).isNull();

        assertThat(ScheduleCalendar.resolve(stored, null, monday)).isSameAs(stored);
    }

    private static Instant next(ReportScheduleFrequency frequency, DayOfWeek dayOfWeek, Integer dayOfMonth,
                                String after) {
        return ScheduleCalendar.nextRun(frequency, dayOfWeek, dayOfMonth, SIX, BERLIN, Instant.parse(after));
    }
}
