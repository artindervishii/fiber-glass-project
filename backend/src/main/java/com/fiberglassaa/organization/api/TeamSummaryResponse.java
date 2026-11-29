package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record TeamSummaryResponse(
        UUID id,
        @Schema(example = "Fibre Crew Leipzig North") String name,
        @Nullable String description,
        boolean active,
        @Schema(example = "6") int memberCount,
        List<EmployeeRef> supervisors) {
}
