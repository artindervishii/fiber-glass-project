package com.fiberglassaa.leave.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.documents.api.DocumentResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record LeaveRequestResponse(
        UUID id,
        @Schema(description = "Human-readable number.", example = "L-2026-0418") String requestNumber,
        EmployeeRef employee,
        LeaveType type,
        @Schema(example = "2026-12-21") LocalDate startDate,
        @Schema(example = "2026-12-24") LocalDate endDate,
        @Schema(description = "Working days in the range per the employee's schedule and holidays.", example = "4") int workingDays,
        @Schema(description = "Days taken as unpaid because the balance was short.", example = "0") int unpaidDays,
        @Nullable String note,
        LeaveRequestStatus status,
        Instant submittedAt,
        @Schema(description = "Who reviews (pending) or reviewed the request.", example = "Markus Vogel") @Nullable String reviewerName,
        @Schema(example = "Site Supervisor") @Nullable String reviewerJobTitle,
        @Nullable Instant decidedAt,
        @Nullable String decidedByName,
        @Schema(description = "Reviewer's message to the employee.") @Nullable String response,
        @Schema(description = "Whether the employee may cancel it now.") boolean cancellable,
        @Schema(description = "Last day an approved request can be cancelled (\"until 22 Dec\").") @Nullable LocalDate cancellableUntil,
        @Schema(description = "Sick leave: a certificate is expected (can be added later).") boolean certificateRequired,
        @Schema(description = "Hand-in deadline for the certificate, when a deadline rule is configured.") @Nullable LocalDate certificateDueOn,
        List<DocumentResponse> documents,
        long version) {
}
