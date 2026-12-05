package com.fiberglassaa.sitereports.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** Replaces the written parts of a DRAFT report; absent texts are cleared. */
public record SiteReportUpdateRequest(
        @Valid @Nullable SiteReportWeather weather,
        @Nullable @Size(max = 4000) String workPerformed,
        @NotNull @Size(max = 30) List<@Valid @NotNull SiteReportQuantity> quantities,
        @Nullable @Size(max = 2000) String obstructions,
        @Nullable @Size(max = 2000) String incidents,
        @Nullable @Size(max = 2000) String notes,
        @NotNull Long version) {
}
