package com.fiberglassaa.sitereports.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.jspecify.annotations.Nullable;

public record SiteReportWeather(
        @NotNull WeatherCondition condition,
        @Schema(description = "Degrees Celsius, -40 to 50.", example = "8") @Nullable @Min(-40) @Max(50)
        Integer temperatureC) {
}
