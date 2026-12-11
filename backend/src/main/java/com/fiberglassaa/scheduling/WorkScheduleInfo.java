package com.fiberglassaa.scheduling;

import java.time.DayOfWeek;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A work schedule for other modules: minutes for all seven days (0 = no target) and the start and end of the days
 * that have them (only working days can).
 */
public record WorkScheduleInfo(UUID id, String name, Map<DayOfWeek, Integer> minutesByDay,
                               Map<DayOfWeek, ShiftTimes> timesByDay) {

    public WorkScheduleInfo {
        minutesByDay = Map.copyOf(minutesByDay);
        timesByDay = Map.copyOf(timesByDay);
    }

    /** A schedule without start and end times. */
    public WorkScheduleInfo(UUID id, String name, Map<DayOfWeek, Integer> minutesByDay) {
        this(id, name, minutesByDay, Map.of());
    }

    public int weeklyMinutes() {
        return minutesByDay.values().stream().mapToInt(Integer::intValue).sum();
    }

    /** Days with a target, Monday first. */
    public List<DayOfWeek> workDays() {
        return java.util.Arrays.stream(DayOfWeek.values()).filter(day -> minutesByDay.get(day) > 0).toList();
    }

    /** When the shift of that weekday starts and ends; absent when the day has no times. */
    public @Nullable ShiftTimes times(DayOfWeek day) {
        return timesByDay.get(day);
    }

    static WorkScheduleInfo of(WorkSchedule schedule) {
        return new WorkScheduleInfo(schedule.getId(), schedule.getName(), schedule.minutesByDay(),
                schedule.timesByDay());
    }
}
