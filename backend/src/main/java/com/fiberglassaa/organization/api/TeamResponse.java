package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.EmployeeRef;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record TeamResponse(
        UUID id,
        @Schema(example = "Fibre Crew Leipzig North") String name,
        @Nullable String description,
        boolean active,
        List<EmployeeRef> members,
        List<EmployeeRef> supervisors,
        Instant createdAt,
        Instant updatedAt,
        long version) {
}
