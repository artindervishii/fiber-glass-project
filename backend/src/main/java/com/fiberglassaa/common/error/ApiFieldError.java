package com.fiberglassaa.common.error;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(name = "FieldError", description = "One invalid field of the request.")
public record ApiFieldError(
        @Schema(description = "Path of the field in the request, dotted for nested fields.", example = "events[0].occurredAt")
        String field,
        @Schema(example = "REQUIRED")
        FieldErrorCode code) {
}
