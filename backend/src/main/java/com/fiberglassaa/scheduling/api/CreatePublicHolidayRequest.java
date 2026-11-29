package com.fiberglassaa.scheduling.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record CreatePublicHolidayRequest(
        @Schema(description = "ISO 3166-2 region.", example = "DE-SN") @NotBlank @Pattern(regexp = "^[A-Z]{2}(-[A-Z0-9]{1,3})?$") String region,
        @NotNull LocalDate date,
        @NotBlank @Size(max = 150) String name) {
}
