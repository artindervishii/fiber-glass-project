package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record UpdateLeaveBalanceRequest(
        @NotNull @Min(0) @Max(366) Integer entitlementDays,
        @NotNull @Min(0) @Max(366) Integer carriedOverDays,
        @Schema(description = "Reason, kept in the audit trail.") @Nullable @Size(max = 500) String note,
        @Schema(description = "Version from the last read; omit when the year has no balance yet.") @Nullable Long version) {
}
