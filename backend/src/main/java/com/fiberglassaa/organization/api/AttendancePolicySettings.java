package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Working-time rules (German ArbZG by default).")
public record AttendancePolicySettings(
        @Schema(description = "A break is due after this much work.", example = "360") @NotNull @Min(1) @Max(1440) Integer breakAfterMinutes,
        @Schema(example = "30") @NotNull @Min(0) @Max(240) Integer breakRequiredMinutes,
        @Schema(description = "A longer break is due after this much work.", example = "540") @NotNull @Min(1) @Max(1440) Integer extendedBreakAfterMinutes,
        @Schema(example = "45") @NotNull @Min(0) @Max(240) Integer extendedBreakRequiredMinutes,
        @Schema(description = "Shorter breaks are discarded.", example = "60") @NotNull @Min(0) @Max(3600) Integer minBreakSeconds,
        @Schema(description = "Daily maximum; the \"Still working?\" check fires here.", example = "600") @NotNull @Min(1) @Max(1440) Integer dailyLimitMinutes,
        @Schema(description = "Warning before the limit.", example = "570") @NotNull @Min(1) @Max(1440) Integer nearLimitMinutes,
        @NotNull OvertimeRule overtimeRule,
        @Schema(description = "Device clock skew above this is flagged on synced events.", example = "10") @NotNull @Min(1) @Max(1440) Integer largeClockSkewMinutes,
        @Schema(description = "Without location permission, Start Work shows the permission sheet and does not start.") @NotNull Boolean locationRequiredToStart,
        @Schema(description = "An unconfirmed session past the daily limit ends at midnight of its start day (flagged for review).") @NotNull Boolean autoStopUnconfirmedAtMidnight) {
}
