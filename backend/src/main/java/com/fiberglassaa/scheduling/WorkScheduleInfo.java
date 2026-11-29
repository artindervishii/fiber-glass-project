package com.fiberglassaa.scheduling;

import java.time.DayOfWeek;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** A work schedule for other modules: minutes for all seven days (0 = no target). */
public record WorkScheduleInfo(UUID id, String name, Map<DayOfWeek, Integer> minutesByDay) {

    public WorkScheduleInfo {
        minutesByDay = Map.copyOf(minutesByDay);
    }

    public int weeklyMinutes() {
        return minutesByDay.values().stream().mapToInt(Integer::intValue).sum();
    }

    /** Days with a target, Monday first. */
    public List<DayOfWeek> workDays() {
        return java.util.Arrays.stream(DayOfWeek.values()).filter(day -> minutesByDay.get(day) > 0).toList();
    }

    static WorkScheduleInfo of(WorkSchedule schedule) {
        return new WorkScheduleInfo(schedule.getId(), schedule.getName(), schedule.minutesByDay());
    }
}
