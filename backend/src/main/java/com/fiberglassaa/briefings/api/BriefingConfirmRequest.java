package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "One answer per question; empty or absent when the briefing has no questions.")
public record BriefingConfirmRequest(@Nullable @Size(max = 5) List<@NotNull @Valid BriefingAnswer> answers) {
}
