package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;

public record EmployeeCreatedResponse(
        EmployeeResponse employee,
        @Schema(description = "Shown once. The employee must change it at first login.", example = "K7m-2pQx-9tRw")
        String oneTimePassword) {
}
