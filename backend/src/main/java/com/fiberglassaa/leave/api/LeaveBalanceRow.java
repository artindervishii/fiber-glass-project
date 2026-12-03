package com.fiberglassaa.leave.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

@Schema(description = "One employee's annual leave balance in the balances list; the same figures as "
        + "GET /employees/{employeeId}/leave-balances/{year}.")
public record LeaveBalanceRow(
        EmployeeRef employee,
        @Schema(description = "Absent when the employee is in no team.") @Nullable IdName team,
        @Schema(example = "2026") int year,
        @Schema(example = "26") int entitlementDays,
        @Schema(example = "2") int carriedOverDays,
        @Nullable LocalDate carryOverExpiresOn,
        @Schema(example = "0") int adjustmentDays,
        @Schema(example = "28") int totalDays,
        @Schema(example = "15") int usedDays,
        @Schema(example = "6") int approvedUpcomingDays,
        @Schema(example = "1") int pendingDays,
        @Schema(example = "6") int remainingDays,
        @Schema(description = "Send back when editing the balance.") long version) {
}
