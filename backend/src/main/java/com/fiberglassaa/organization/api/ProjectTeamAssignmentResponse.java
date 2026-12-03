package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "A team assigned to a project (optionally one job site). Every member of the team is assigned "
        + "for the same dates; members who join or leave the team later follow automatically.")
public record ProjectTeamAssignmentResponse(
        UUID id,
        IdName project,
        IdName team,
        @Schema(description = "Absent: all of the project's job sites.") @Nullable IdName jobSite,
        LocalDate validFrom,
        @Schema(description = "Inclusive; absent for open-ended.") @Nullable LocalDate validTo,
        @Schema(description = "Current members of the team.", example = "6") int memberCount,
        Instant createdAt,
        long version) {
}
