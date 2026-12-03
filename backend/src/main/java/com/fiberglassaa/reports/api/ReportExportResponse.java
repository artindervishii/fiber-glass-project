package com.fiberglassaa.reports.api;

import com.fiberglassaa.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One export of the caller's export history.")
public record ReportExportResponse(
        UUID id,
        ReportKey report,
        ReportFormat format,
        ReportExportStatus status,
        ReportParameters parameters,
        Instant createdAt,
        @Nullable Instant startedAt,
        @Nullable Instant completedAt,
        @Schema(description = "READY files are deleted at this time (30 days after creation).") Instant expiresAt,
        @Schema(example = "timesheets_2026-11-01_2026-11-30.xlsx") @Nullable String fileName,
        @Nullable Long sizeBytes,
        @Nullable Long rowCount,
        @Schema(description = "FAILED only: FORBIDDEN when the caller's access changed, VALIDATION_FAILED, or "
                + "INTERNAL_ERROR.")
        @Nullable ErrorCode failureCode,
        @Schema(description = "The chosen columns; absent when the export has all columns.")
        @Nullable List<String> columns,
        boolean includeTotals,
        @Schema(description = "RUNNING and later: rows written so far (\"584 of 912 rows\"), totals rows included.")
        @Nullable Long rowsWritten,
        @Schema(description = "Rows the file will have, when known before it is written.") @Nullable Long expectedRows,
        @Schema(description = "Set when a scheduled export made it (\"Scheduled export\").") @Nullable UUID scheduleId) {
}
