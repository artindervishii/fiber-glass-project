package com.fiberglassaa.corrections.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CreateTimeCorrectionRequest(
        @NotNull @PastOrPresent LocalDate date,
        @Schema(description = "Session to correct; omit for MISSING_START without any session.") @Nullable UUID sessionId,
        @NotNull CorrectionType type,
        @NotNull @Valid TimeValues requested,
        @NotNull CorrectionReason reasonCode,
        @Nullable @Size(max = 500) String note) {
}
