package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "A scheduled export. It runs as its owner with the access they hold at run time; each run lands "
        + "in the owner's export history.")
public record ReportScheduleRequest(
        @Schema(example = "Weekly overtime") @NotBlank @Size(max = 100) String name,
        @NotNull ReportKey report,
        @NotNull ReportFormat format,
        @Schema(description = "Filters except the period (from, to, year), which each run sets from period.")
        @NotNull @Valid ReportParameters parameters,
        @Schema(description = "Required for reports over a period (PREVIOUS_DAY, PREVIOUS_WEEK or PREVIOUS_MONTH) and "
                + "for LEAVE_BALANCES (CURRENT_YEAR or PREVIOUS_YEAR); optional for LEAVE_REQUESTS.")
        @Nullable ReportSchedulePeriod period,
        @NotNull ReportScheduleFrequency frequency,
        @Schema(description = "WEEKLY only.", example = "MONDAY") @Nullable DayOfWeek dayOfWeek,
        @Schema(description = "MONTHLY only.", example = "1") @Nullable @Min(1) @Max(28) Integer dayOfMonth,
        @Schema(description = "Local time in the company time zone.", type = "string", example = "06:00")
        @NotNull LocalTime timeOfDay,
        @Nullable @Size(min = 1, max = 60) List<String> columns,
        @Nullable Boolean includeTotals,
        @Schema(description = "Default true; a paused schedule does not run.") @Nullable Boolean active,
        @Schema(description = "Updates only: the version read; a stale version answers CONFLICT.") @Nullable Long version) {
}
