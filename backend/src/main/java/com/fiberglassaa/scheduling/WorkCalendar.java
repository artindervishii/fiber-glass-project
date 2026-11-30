package com.fiberglassaa.scheduling;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pure calendar arithmetic for one employee: schedule minutes per weekday plus the public holidays of
 * their region. A public holiday has no target, whatever the schedule says.
 */
public final class WorkCalendar {

    private final Map<DayOfWeek, Integer> minutesByDay;
    private final Map<LocalDate, String> holidays;

    public WorkCalendar(Map<DayOfWeek, Integer> minutesByDay, Map<LocalDate, String> holidays) {
        this.minutesByDay = Map.copyOf(minutesByDay);
        this.holidays = Map.copyOf(holidays);
    }

    /** Target minutes for the date: 0 on public holidays and on weekdays without a schedule target. */
    public int targetMinutes(LocalDate date) {
        if (holidays.containsKey(date)) {
            return 0;
        }
        return minutesByDay.getOrDefault(date.getDayOfWeek(), 0);
    }

    /** Target minutes for every date of the range, in date order. */
    public Map<LocalDate, Integer> targetMinutes(LocalDate from, LocalDate to) {
        Map<LocalDate, Integer> result = new LinkedHashMap<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            result.put(date, targetMinutes(date));
        }
        return result;
    }

    public WorkingDays workingDays(LocalDate from, LocalDate to) {
        List<LocalDate> working = new ArrayList<>();
        List<DayOff> daysOff = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            String holiday = holidays.get(date);
            if (holiday != null) {
                daysOff.add(new DayOff(date, DayOffReason.HOLIDAY, holiday));
            } else if (minutesByDay.getOrDefault(date.getDayOfWeek(), 0) > 0) {
                working.add(date);
            } else {
                daysOff.add(new DayOff(date, DayOffReason.WEEKEND, null));
            }
        }
        return new WorkingDays(working, daysOff);
    }

    /**
     * The {@code n}-th working day after {@code date} (n = 0 returns the next working day on or after
     * {@code date}), searching at most a year ahead.
     */
    public LocalDate nthWorkingDayAfter(LocalDate date, int n) {
        LocalDate candidate = n == 0 ? date : date.plusDays(1);
        int found = 0;
        for (int i = 0; i < 370; i++, candidate = candidate.plusDays(1)) {
            if (targetMinutes(candidate) > 0) {
                if (found == Math.max(0, n - 1)) {
                    return candidate;
                }
                found++;
            }
        }
        throw new IllegalStateException("No working day within a year after " + date);
    }
}
