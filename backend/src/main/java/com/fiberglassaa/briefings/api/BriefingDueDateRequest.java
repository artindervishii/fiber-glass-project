package com.fiberglassaa.briefings.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record BriefingDueDateRequest(@NotNull LocalDate dueOn, @NotNull Long version) {
}
