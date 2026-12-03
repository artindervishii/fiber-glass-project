package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One of the caller's scheduled exports.")
public record ReportScheduleResponse(
        UUID id,
        String name,
        ReportKey report,
        ReportFormat format,
        ReportParameters parameters,
        @Nullable ReportSchedulePeriod period,
        ReportScheduleFrequency frequency,
        @Nullable DayOfWeek dayOfWeek,
        @Nullable Integer dayOfMonth,
        @Schema(type = "string", example = "06:00") LocalTime timeOfDay,
        @Schema(example = "Europe/Berlin") String timeZone,
        @Nullable List<String> columns,
        boolean includeTotals,
        boolean active,
        @Schema(description = "Active schedules only.") @Nullable Instant nextRunAt,
        @Nullable Instant lastRunAt,
        @Schema(description = "The export of the last run (in the export history while it is kept).")
        @Nullable UUID lastExportId,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
