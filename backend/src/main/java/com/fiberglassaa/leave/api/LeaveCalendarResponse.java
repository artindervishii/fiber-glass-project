package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "A page of employees with their leave days in the period, plus the public holidays of the "
        + "regions of the employees on this page.")
public record LeaveCalendarResponse(
        @Schema(example = "2026-12-01") LocalDate from,
        @Schema(example = "2026-12-31") LocalDate to,
        List<LeaveCalendarEntry> items,
        @Schema(description = "Zero-based page index.", example = "0") int page,
        @Schema(example = "20") int size,
        @Schema(example = "57") long totalItems,
        @Schema(example = "3") int totalPages,
        @Schema(description = "One entry per region that occurs in items, by region.") List<RegionHolidays> holidays) {
}
