package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Employee row in lists.")
public record EmployeeSummaryResponse(
        UUID id,
        @Schema(example = "FG-1042") String employeeNumber,
        @Schema(example = "Arben") String firstName,
        @Schema(example = "Krasniqi") String lastName,
        @Schema(example = "Arben Krasniqi") String displayName,
        @Nullable String email,
        @Nullable String jobTitle,
        @Nullable IdName team,
        boolean active) {
}
