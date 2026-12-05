package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

@Schema(description = "Active employees to add to a published briefing (e.g. people who joined later).")
public record BriefingRecipientsRequest(@NotEmpty @Size(max = 500) List<@NotNull UUID> employeeIds) {
}
