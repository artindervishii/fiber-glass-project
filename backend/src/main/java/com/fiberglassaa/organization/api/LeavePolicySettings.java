package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.jspecify.annotations.Nullable;

@Schema(description = "Leave rules.")
public record LeavePolicySettings(
        @Schema(description = "Default yearly entitlement.", example = "26") @NotNull @Min(0) @Max(366) Integer annualLeaveDays,
        @Schema(description = "Carried-over days expire on this month/day of the following year.", example = "3") @NotNull @Min(1) @Max(12) Integer carryOverExpiryMonth,
        @Schema(example = "31") @NotNull @Min(1) @Max(31) Integer carryOverExpiryDay,
        @NotNull Boolean halfDaysAllowed,
        @Schema(description = "A sick certificate is expected from this sick day on (1 = first day).", example = "1") @NotNull @Min(1) @Max(30) Integer sickCertificateRequiredFromDay,
        @Schema(example = "10485760") @NotNull @Min(1) @Max(52428800) Integer sickCertificateMaxBytes,
        @Schema(description = "The certificate is due on this working day after the sick leave ends.", example = "1") @NotNull @Min(0) @Max(30) Integer sickCertificateDueWorkingDays,
        @Schema(description = "Warn when approving leave would take a team below its minimum crew; the approver then "
                + "gives a reason. In a change, absent keeps the current value.")
        @Nullable Boolean staffingWarning) {
}
