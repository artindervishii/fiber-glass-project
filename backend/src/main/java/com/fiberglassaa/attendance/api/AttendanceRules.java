package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Policy values the app needs to compute flags offline.")
public record AttendanceRules(
        @Schema(example = "360") int breakDueAfterMinutes,
        @Schema(example = "30") int requiredBreakMinutes,
        @Schema(example = "540") int extendedBreakDueAfterMinutes,
        @Schema(example = "45") int extendedRequiredBreakMinutes,
        @Schema(description = "Breaks shorter than this are discarded.", example = "60") int minBreakSeconds,
        @Schema(description = "Today's target for this employee.", example = "480") int overtimeAfterMinutes,
        @Schema(example = "570") int nearLimitMinutes,
        @Schema(example = "600") int dailyLimitMinutes,
        @Schema(description = "Without location permission, work can't start.", example = "true") boolean locationRequiredToStart,
        @Schema(description = "Without LIMIT_CONFIRMED, an open session is ended at midnight of its start day and flagged.", example = "true") boolean autoStopUnconfirmedAtMidnight) {
}
