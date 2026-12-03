package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record UpdateTeamRequest(
        @NotBlank @Size(max = 100) String name,
        @Nullable @Size(max = 500) String description,
        @Schema(description = "Minimum crew on site, used for leave staffing warnings. Absent keeps the current "
                + "value; 0 removes it.", example = "6")
        @Nullable @Min(0) @Max(999) Integer minCrew,
        @NotNull Boolean active,
        @NotNull Long version) {
}
