package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "An answer option. The server assigns new IDs; an id sent here only marks the correct option.")
public record BriefingOptionRequest(
        @Nullable UUID id,
        @NotBlank @Size(max = 200) String text) {
}
