package com.fiberglassaa.scheduling.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.DayOfWeek;
import org.jspecify.annotations.Nullable;

public record WorkScheduleDay(
        @NotNull DayOfWeek dayOfWeek,
        @Schema(example = "480") @NotNull @Min(0) @Max(1440) Integer targetMinutes,
        @Schema(description = "When the shift starts, HH:mm in the employee's time zone. Only on days with target "
                + "minutes, together with endTime. Times turn on the clock-in and clock-out reminders.",
                example = "07:00", pattern = WorkScheduleDay.TIME)
        @Nullable @Pattern(regexp = WorkScheduleDay.TIME) String startTime,
        @Schema(description = "When the shift ends, HH:mm. Earlier than startTime: the shift ends the next day "
                + "(it still counts toward its start day).", example = "15:30", pattern = WorkScheduleDay.TIME)
        @Nullable @Pattern(regexp = WorkScheduleDay.TIME) String endTime) {

    /** A wall-clock time, 00:00 to 23:59. */
    public static final String TIME = "^([01]\\d|2[0-3]):[0-5]\\d$";

    /** A day without start and end times. */
    public WorkScheduleDay(DayOfWeek dayOfWeek, Integer targetMinutes) {
        this(dayOfWeek, targetMinutes, null, null);
    }
}
