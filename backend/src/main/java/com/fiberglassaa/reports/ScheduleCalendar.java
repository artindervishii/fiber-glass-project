package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportScheduleFrequency;
import com.fiberglassaa.reports.api.ReportSchedulePeriod;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;
import org.jspecify.annotations.Nullable;

/** When a scheduled export runs next, and which period a run covers. Plain calculations, no clock of its own. */
final class ScheduleCalendar {

    private ScheduleCalendar() {
    }

    /**
     * The first run strictly after {@code after}: on the schedule's day at {@code timeOfDay} in {@code zone}. A time
     * that does not exist on a day (clocks moved forward) runs at the first moment after the gap.
     */
    static Instant nextRun(ReportScheduleFrequency frequency, @Nullable DayOfWeek dayOfWeek,
                           @Nullable Integer dayOfMonth, LocalTime timeOfDay, ZoneId zone, Instant after) {
        LocalDate date = after.atZone(zone).toLocalDate();
        for (int i = 0; i < 64; i++) {
            LocalDate candidate = switch (frequency) {
                case DAILY -> date;
                case WEEKLY -> date.with(TemporalAdjusters.nextOrSame(require(dayOfWeek)));
                case MONTHLY -> {
                    LocalDate inMonth = date.withDayOfMonth(require(dayOfMonth));
                    yield inMonth.isBefore(date) ? inMonth.plusMonths(1) : inMonth;
                }
            };
            Instant run = ZonedDateTime.of(candidate, timeOfDay, zone).toInstant();
            if (run.isAfter(after)) {
                return run;
            }
            date = candidate.plusDays(1);
        }
        throw new IllegalStateException("No next run found for " + frequency);
    }

    /**
     * The stored filters with the period of a run on {@code runDate}: from/to for day, week and month periods, the
     * year for year periods. Without a period the filters stay as they are.
     */
    static ReportParameters resolve(ReportParameters stored, @Nullable ReportSchedulePeriod period,
                                    LocalDate runDate) {
        if (period == null) {
            return stored;
        }
        LocalDate from = null;
        LocalDate to = null;
        Integer year = null;
        switch (period) {
            case PREVIOUS_DAY -> {
                from = runDate.minusDays(1);
                to = from;
            }
            case PREVIOUS_WEEK -> {
                from = runDate.with(DayOfWeek.MONDAY).minusWeeks(1);
                to = from.plusDays(6);
            }
            case PREVIOUS_MONTH -> {
                from = runDate.withDayOfMonth(1).minusMonths(1);
                to = from.with(TemporalAdjusters.lastDayOfMonth());
            }
            case CURRENT_YEAR -> year = runDate.getYear();
            case PREVIOUS_YEAR -> year = runDate.getYear() - 1;
        }
        return new ReportParameters(from, to, stored.teamId(), stored.employeeId(), stored.search(), stored.active(),
                stored.leaveStatus(), stored.leaveType(), year, stored.projectId(), stored.approval());
    }

    private static <T> T require(@Nullable T value) {
        if (value == null) {
            throw new IllegalArgumentException("The schedule's day is missing");
        }
        return value;
    }
}
