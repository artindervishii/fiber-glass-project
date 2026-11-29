package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CreateLeaveRequest(
        @NotNull LeaveType type,
        @NotNull LocalDate startDate,
        @Schema(description = "Inclusive.") @NotNull LocalDate endDate,
        @Nullable @Size(max = 500) String note,
        @Schema(description = "Take missing annual days as unpaid instead of failing with LEAVE_INSUFFICIENT_BALANCE. Default false.")
        @Nullable Boolean takeShortfallAsUnpaid,
        @Schema(description = "Documents uploaded with POST /me/documents to attach.") @Nullable @Size(max = 10) List<@NotNull UUID> documentIds) {
}
