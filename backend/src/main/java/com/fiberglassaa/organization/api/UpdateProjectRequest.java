package com.fiberglassaa.organization.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

public record UpdateProjectRequest(
        @NotBlank @Size(max = 150) String name,
        @Nullable @Size(max = 1000) String description,
        @Nullable @Size(max = 150) String clientName,
        @NotNull ProjectStatus status,
        @Nullable LocalDate startsOn,
        @Nullable LocalDate endsOn,
        @NotNull Long version) {
}
