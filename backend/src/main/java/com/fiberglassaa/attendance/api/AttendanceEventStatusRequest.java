package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record AttendanceEventStatusRequest(
        @Schema(description = "clientEventIds of synced events, e.g. those still shown as \"In review\". At most 200.")
        @NotEmpty @Size(max = 200) List<@NotNull UUID> clientEventIds) {
}
