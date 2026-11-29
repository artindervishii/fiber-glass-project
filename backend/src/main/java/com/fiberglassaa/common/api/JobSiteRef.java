package com.fiberglassaa.common.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Reference to a job site.")
public record JobSiteRef(
        UUID id,
        @Schema(example = "FTTH Leipzig-Gohlis · Lot 3") String name,
        @Schema(description = "Street and number.", example = "Georg-Schumann-Straße 118") @Nullable String address) {
}
