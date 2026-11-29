package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record AssignmentResponse(
        UUID id,
        EmployeeRef employee,
        IdName project,
        @Nullable IdName jobSite,
        LocalDate validFrom,
        @Nullable LocalDate validTo,
        Instant createdAt,
        long version) {
}
