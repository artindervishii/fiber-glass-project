package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record ProjectResponse(
        UUID id,
        @Schema(example = "FTTH-LE-GOH") String code,
        @Schema(example = "FTTH Leipzig-Gohlis") String name,
        @Nullable String description,
        @Nullable String clientName,
        ProjectStatus status,
        @Nullable LocalDate startsOn,
        @Nullable LocalDate endsOn,
        @Schema(example = "3") int jobSiteCount,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
