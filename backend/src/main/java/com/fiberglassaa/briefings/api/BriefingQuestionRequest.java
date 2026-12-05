package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A comprehension question as written (a BriefingQuestion without server IDs). Mark the correct "
        + "option with correctOptionId (the id of one of these options) or correctOptionIndex (0-based). The server "
        + "assigns new IDs to the question and its options.")
public record BriefingQuestionRequest(
        @Schema(description = "Ignored; the server assigns IDs.") @Nullable UUID id,
        @NotBlank @Size(max = 300) String text,
        @NotNull @Size(min = 2, max = 4) List<@NotNull @Valid BriefingOptionRequest> options,
        @Nullable UUID correctOptionId,
        @Nullable @Min(0) @Max(3) Integer correctOptionIndex) {
}
