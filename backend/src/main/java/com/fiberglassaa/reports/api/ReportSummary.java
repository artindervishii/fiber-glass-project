package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Figures over the whole report (every row and every column, chosen or not), for the preview's tiles: the backend
 * adds them up so the dashboard only shows them.
 */
@Schema(description = "Totals over the whole report, for the preview's tiles.")
public record ReportSummary(
        @Schema(description = "Rows of the whole report.", example = "912") long rows,
        @Schema(description = "Different employees in the report; absent when it has no employee column.",
                example = "48") @Nullable Integer employees,
        @Schema(description = "Different teams named in the report; absent when it has no team column.",
                example = "6") @Nullable Integer teams,
        @Schema(description = "The sum of every MINUTES and DAYS column, in catalog order.")
        List<Total> totals,
        @Schema(description = "Rows per value of the status-like columns (dayType, leaveType, approvalStatus, "
                + "status, absence, leaveStatus, type); empty cells are not counted.")
        List<ValueCount> counts) {

    public record Total(
            @Schema(example = "workedMinutes") String column,
            @Schema(description = "Minutes are whole numbers; days may have a fraction.", example = "307775")
            BigDecimal value) {
    }

    public record ValueCount(
            @Schema(example = "leaveType") String column,
            @Schema(example = "SICK") String value,
            @Schema(example = "8") long rows) {
    }
}
