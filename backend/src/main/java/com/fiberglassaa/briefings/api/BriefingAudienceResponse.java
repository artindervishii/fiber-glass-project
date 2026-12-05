package com.fiberglassaa.briefings.api;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

@Schema(description = "The audience as defined (teams and employees as they are now).")
public record BriefingAudienceResponse(
        BriefingAudienceType type,
        @Schema(description = "TEAMS only.") @Nullable List<IdName> teams,
        @Schema(description = "EMPLOYEES only.") @Nullable List<EmployeeRef> employees) {
}
