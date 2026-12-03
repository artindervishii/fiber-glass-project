package com.fiberglassaa.documents.api;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;

/** The leave request a document is attached to, e.g. the sick leave a certificate belongs to. */
public record LinkedLeaveRequest(
        @Schema(description = "Open it with GET /leave-requests/{id}.") UUID id,
        LeaveType type,
        @Schema(example = "2026-10-12") LocalDate startDate,
        @Schema(example = "2026-10-13") LocalDate endDate,
        LeaveRequestStatus status) {
}
