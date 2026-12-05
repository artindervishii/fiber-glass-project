package com.fiberglassaa.sitereports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** A quantity of work done, e.g. 120 METER of trench. */
public record SiteReportQuantity(
        @Schema(example = "Trench dug") @NotBlank @Size(max = 120) String activity,
        @Schema(description = "Greater than 0, at most 1,000,000, at most 2 decimals.", example = "120.5")
        @NotNull @DecimalMin(value = "0", inclusive = false) @DecimalMax("1000000") @Digits(integer = 7, fraction = 2)
        BigDecimal quantity,
        @NotNull QuantityUnit unit) {
}
