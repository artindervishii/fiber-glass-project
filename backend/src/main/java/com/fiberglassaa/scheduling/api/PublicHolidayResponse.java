package com.fiberglassaa.scheduling.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;

public record PublicHolidayResponse(
        UUID id,
        @Schema(example = "DE-SN") String region,
        @Schema(example = "2026-11-18") LocalDate date,
        @Schema(example = "Buß- und Bettag") String name,
        long version) {
}
