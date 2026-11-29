package com.fiberglassaa.common.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

/** Reference to a named resource (team, project, role, ...). */
@Schema(description = "Reference to a named resource.")
public record IdName(UUID id, @Schema(example = "Fibre Crew Leipzig North") String name) {
}
