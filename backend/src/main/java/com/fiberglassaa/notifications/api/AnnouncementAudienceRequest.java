package com.fiberglassaa.notifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "An audience to preview while writing an announcement.")
public record AnnouncementAudienceRequest(
        @NotNull AnnouncementAudience audience,
        @Schema(description = "TEAMS only.") @Nullable @Size(max = 50) List<@NotNull UUID> teamIds,
        @Schema(description = "EMPLOYEES only.") @Nullable @Size(max = 500) List<@NotNull UUID> employeeIds) {
}
