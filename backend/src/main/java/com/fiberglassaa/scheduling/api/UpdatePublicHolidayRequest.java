package com.fiberglassaa.scheduling.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record UpdatePublicHolidayRequest(
        @NotNull LocalDate date,
        @NotBlank @Size(max = 150) String name,
        @NotNull Long version) {
}
