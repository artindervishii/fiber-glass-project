package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "What a leave request would mean, computed by the server before submitting.")
public record LeavePreviewResponse(
        @Schema(example = "10") int workingDays,
        List<ExcludedDate> excludedDates,
        @Schema(description = "Remaining annual days before this request.", example = "6") int balanceBefore,
        @Schema(description = "Remaining annual days after it (unchanged for SICK/UNPAID/OTHER).", example = "0") int balanceAfter,
        @Schema(description = "Days missing from the balance; can be taken as unpaid.", example = "4") int shortfallDays,
        @Schema(description = "With a shortfall: end date that fits the balance (\"Shorten to 6 days · 7 – 14 Dec\").")
        @Nullable LocalDate shortenedEndDate,
        @Schema(description = "Pending or approved requests in the same range.") List<OverlappingLeave> overlapping,
        boolean certificateRequired) {
}
