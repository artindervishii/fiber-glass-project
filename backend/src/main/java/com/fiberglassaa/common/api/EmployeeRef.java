package com.fiberglassaa.common.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

/** Minimal reference to an employee used inside other resources. */
@Schema(description = "Reference to an employee.")
public record EmployeeRef(
        UUID id,
        @Schema(example = "FG-1042") String employeeNumber,
        @Schema(example = "Arben Krasniqi") String displayName) {
}
