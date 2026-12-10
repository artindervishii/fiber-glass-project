package com.fiberglassaa.scheduling;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.LocalTime;
import org.jspecify.annotations.Nullable;

/** One working day of a schedule: its target and, optionally, when the shift starts and ends (wall-clock times). */
@Embeddable
public class ScheduledDay {

    @Column(name = "target_minutes", nullable = false)
    private int targetMinutes;

    @Column(name = "start_time")
    private @Nullable LocalTime startTime;

    @Column(name = "end_time")
    private @Nullable LocalTime endTime;

    protected ScheduledDay() {
    }

    ScheduledDay(int targetMinutes, @Nullable ShiftTimes times) {
        this.targetMinutes = targetMinutes;
        this.startTime = times == null ? null : times.start();
        this.endTime = times == null ? null : times.end();
    }

    int targetMinutes() {
        return targetMinutes;
    }

    @Nullable ShiftTimes times() {
        return startTime == null || endTime == null ? null : new ShiftTimes(startTime, endTime);
    }
}
