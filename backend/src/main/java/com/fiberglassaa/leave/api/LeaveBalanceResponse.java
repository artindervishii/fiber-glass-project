package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Annual leave balance for one year, in full days (\"6 days of 28\").")
public record LeaveBalanceResponse(
        UUID employeeId,
        @Schema(example = "2026") int year,
        @Schema(example = "26") int entitlementDays,
        @Schema(example = "2") int carriedOverDays,
        @Schema(description = "Carried-over days not used by then expire.", example = "2026-03-31") @Nullable LocalDate carryOverExpiresOn,
        @Schema(description = "Sum of HR adjustments for the year (positive or negative), already part of totalDays.",
                example = "0")
        int adjustmentDays,
        @Schema(description = "Entitlement plus carry-over that is still valid, plus adjustments.", example = "28")
        int totalDays,
        @Schema(description = "Approved leave already taken (\"Used\").", example = "15") int usedDays,
        @Schema(description = "Approved leave still ahead (\"Planned\").", example = "6") int approvedUpcomingDays,
        @Schema(description = "Requested, not yet decided (\"Pending\").", example = "1") int pendingDays,
        @Schema(description = "total − used − planned − pending (\"Left\").", example = "6") int remainingDays,
        @Schema(description = "Send back when editing the balance.") long version) {
}
