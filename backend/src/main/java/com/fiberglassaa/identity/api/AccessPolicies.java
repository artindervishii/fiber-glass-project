package com.fiberglassaa.identity.api;

import com.fiberglassaa.organization.api.OvertimeRule;
import io.swagger.v3.oas.annotations.media.Schema;

/** Company policies the dashboard needs for its labels, readable without settings.manage. */
@Schema(description = "Company policies that change how the dashboard labels figures. Read-only; they are changed "
        + "under company settings.")
public record AccessPolicies(
        @Schema(description = "Whether overtime counts beyond the daily or the weekly target, e.g. for labelling "
                + "overtime \"daily\" or \"weekly\".")
        OvertimeRule overtimeRule) {
}
