package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Who answers questions about the briefing: an employee, a name, or both (at least one).")
public record BriefingContactRequest(
        @Nullable UUID employeeId,
        @Schema(example = "Markus Vogel") @Nullable @Size(max = 120) String name,
        @Schema(example = "+49 151 5550104") @Nullable @Size(max = 40) String phone) {
}
