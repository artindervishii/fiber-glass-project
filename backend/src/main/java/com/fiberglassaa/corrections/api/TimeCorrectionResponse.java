package com.fiberglassaa.corrections.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record TimeCorrectionResponse(
        UUID id,
        EmployeeRef employee,
        @Schema(description = "Working day the correction is for.", example = "2026-11-26") LocalDate date,
        @Nullable UUID sessionId,
        CorrectionType type,
        @Schema(description = "Recorded values at submission time.") @Nullable TimeValues original,
        TimeValues requested,
        @Schema(description = "Worked minutes of the day if approved (\"New total 8:30 h\").") @Nullable Integer requestedWorkedMinutes,
        @Schema(description = "Supervisor's suggested values on rejection (\"Request again with 15:50\").")
        @Nullable TimeValues reviewerProposal,
        CorrectionReason reasonCode,
        @Nullable String note,
        CorrectionStatus status,
        Instant submittedAt,
        @Schema(description = "Who reviews (pending) or reviewed the request.", example = "Markus Vogel") @Nullable String reviewerName,
        @Nullable Instant decidedAt,
        @Nullable String decidedByName,
        @Schema(description = "Reviewer's message to the employee.") @Nullable String response,
        long version) {
}
