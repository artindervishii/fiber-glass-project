package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

@Schema(description = "Adds or removes full days from one year's balance, with a reason for the audit trail.")
public record LeaveBalanceAdjustmentRequest(
        @Schema(description = "Positive adds days, negative removes them; not 0.", example = "2")
        @NotNull @Min(-366) @Max(366) Integer days,
        @Schema(example = "Overtime compensation agreed with the site manager")
        @NotBlank @Size(max = 500) String reason,
        @Schema(description = "Balance version from the last read; CONFLICT when someone changed it since.")
        @Nullable Long version) {
}
