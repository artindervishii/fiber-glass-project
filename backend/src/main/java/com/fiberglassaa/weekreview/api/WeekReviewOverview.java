package com.fiberglassaa.weekreview.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;

@Schema(description = "Tab counts and totals of a week for everyone the list shows with the same filters (status "
        + "aside).")
public record WeekReviewOverview(
        @Schema(example = "2026-11-23") LocalDate weekStart,
        @Schema(example = "2026-11-29") LocalDate weekEnd,
        @Schema(description = "The week's last day is over (company time zone).") boolean weekComplete,
        @Schema(description = "Employees listed.", example = "48") int employees,
        @Schema(example = "31") int notReviewed,
        @Schema(example = "14") int approved,
        @Schema(example = "2") int clarificationRequested,
        @Schema(example = "1") int reopened,
        @Schema(description = "Not reviewed or reopened, and no pending correction.", example = "29")
        int readyToApprove,
        @Schema(example = "114900") int targetMinutes,
        @Schema(example = "88955") int workedMinutes,
        @Schema(example = "0") int creditedMinutes,
        @Schema(example = "7880") int breakMinutes,
        @Schema(example = "2790") int overtimeMinutes,
        @Schema(description = "Employees with overtime this week.", example = "9") int employeesWithOvertime,
        @Schema(example = "1440") int missingMinutes,
        @Schema(description = "Past workdays with nothing or too little recorded.", example = "3") int incompleteDays,
        @Schema(description = "Days worked (for averages).", example = "180") int workedDays,
        @Schema(description = "Employees with a pending time correction in the week (cannot be approved yet).",
                example = "5")
        int employeesWithPendingCorrections) {
}
