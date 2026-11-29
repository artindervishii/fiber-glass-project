package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

public record CreateProjectRequest(
        @Schema(example = "FTTH-LE-GOH") @NotBlank @Size(max = 30) @Pattern(regexp = "^[A-Za-z0-9._-]+$") String code,
        @NotBlank @Size(max = 150) String name,
        @Nullable @Size(max = 1000) String description,
        @Nullable @Size(max = 150) String clientName,
        @Schema(description = "Defaults to ACTIVE.") @Nullable ProjectStatus status,
        @Nullable LocalDate startsOn,
        @Nullable LocalDate endsOn) {
}
