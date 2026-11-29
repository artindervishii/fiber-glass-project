package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;

public record PermissionResponse(
        @Schema(example = "leave.approve.team") String code,
        @Schema(example = "Approve or reject leave of supervised teams") String description) {
}
