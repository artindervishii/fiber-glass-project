package com.fiberglassaa.scheduling.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record UpdateWorkScheduleRequest(
        @NotBlank @Size(max = 100) String name,
        @Nullable @Size(max = 500) String description,
        @NotNull Boolean active,
        @NotNull @Size(max = 7) List<@Valid WorkScheduleDay> days,
        @NotNull Long version) {
}
