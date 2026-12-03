package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record CreateTeamRequest(
        @NotBlank @Size(max = 100) String name,
        @Nullable @Size(max = 500) String description,
        @Schema(description = "Minimum crew on site, used for leave staffing warnings; absent or 0 for none.",
                example = "6")
        @Nullable @Min(0) @Max(999) Integer minCrew) {
}
