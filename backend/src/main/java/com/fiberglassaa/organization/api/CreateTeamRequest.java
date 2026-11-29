package com.fiberglassaa.organization.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record CreateTeamRequest(
        @NotBlank @Size(max = 100) String name,
        @Nullable @Size(max = 500) String description) {
}
