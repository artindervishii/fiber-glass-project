package com.fiberglassaa.briefings.api;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record BriefingAnswer(@NotNull UUID questionId, @NotNull UUID optionId) {
}
