package com.fiberglassaa.weekreview.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.timesheet.api.TimesheetDaySummary;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "The review of one employee's ISO week (Monday to Sunday).")
public record WeekReviewResponse(
        EmployeeRef employee,
        @Schema(example = "2026-11-23") LocalDate weekStart,
        @Schema(example = "2026-11-29") LocalDate weekEnd,
        WeekReviewStatus status,
        @Schema(description = "The latest approval or clarification request.") @Nullable Instant reviewedAt,
        @Nullable UUID reviewedByUserId,
        @Schema(example = "Markus Vogel") @Nullable String reviewedByName,
        @Schema(description = "CLARIFICATION_REQUESTED: the question; APPROVED: the optional note.")
        @Nullable String message,
        @Schema(description = "REOPENED only.") @Nullable Instant reopenedAt,
        @Schema(description = "REOPENED only.") @Nullable WeekReopenReason reopenReason,
        @Schema(description = "Oldest first.") List<WeekReviewHistoryEntry> history,
        @Schema(description = "Send back when approving or asking; 0 while NOT_REVIEWED.") long version,
        @Schema(description = "Absent when the employee is in no team.") @Nullable IdName team,
        @Schema(description = "The week's last day is over (employee's time zone). Running weeks can already be "
                + "approved; any attendance recorded after that reopens them.")
        boolean weekComplete,
        @Schema(description = "Monday to Sunday, the same figures as the employee's week view.")
        List<TimesheetDaySummary> days,
        @Schema(description = "Contracted minutes of the week (from the work schedule; holidays and days "
                + "outside employment count 0).", example = "2400")
        int targetMinutes,
        @Schema(example = "1930") int workedMinutes,
        @Schema(description = "Paid leave and holidays credited at the day's target.", example = "0")
        int creditedMinutes,
        @Schema(example = "180") int breakMinutes,
        @Schema(description = "Under the company overtime rule (default: per ISO week).", example = "10")
        int overtimeMinutes,
        @Schema(description = "Shortfall of the workdays already over.", example = "0") int missingMinutes,
        @Schema(description = "Days of the week with a pending time correction. Approval is refused (CONFLICT) "
                + "while there are any.", example = "0")
        int pendingCorrectionDays,
        @Schema(description = "Days with a missing clock-out or an attendance event waiting for review.",
                example = "0")
        int openIssueDays) {
}
