package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Counts in the caller's scope: for each active employee and active type the current record "
        + "(the one with the latest expiry), so a renewed certificate no longer counts as expired.")
public record QualificationSummaryResponse(
        @Schema(example = "48") long valid,
        @Schema(example = "3") long expiringSoon,
        @Schema(example = "1") long expired,
        @Schema(description = "Employees with at least one qualification expiring soon or expired.", example = "4")
        long employeesWithIssues) {
}
