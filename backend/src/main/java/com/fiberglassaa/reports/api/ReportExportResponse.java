package com.fiberglassaa.reports.api;

import com.fiberglassaa.common.error.ErrorCode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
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
        @Nullable ErrorCode failureCode) {
}
