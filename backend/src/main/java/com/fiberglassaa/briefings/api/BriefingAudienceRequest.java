package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Who gets the briefing when it is published: active employees of the audience at that moment.")
public record BriefingAudienceRequest(
        @NotNull BriefingAudienceType type,
        @Schema(description = "TEAMS only.") @Nullable @Size(max = 50) List<@NotNull UUID> teamIds,
        @Schema(description = "EMPLOYEES only.") @Nullable @Size(max = 1000) List<@NotNull UUID> employeeIds) {
}
