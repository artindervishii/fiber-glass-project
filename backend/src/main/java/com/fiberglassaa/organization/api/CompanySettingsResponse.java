package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CompanySettingsResponse(
        @Schema(example = "fiberglass-aa GmbH") String companyName,
        @Schema(example = "Leipzig") @Nullable String companyCity,
        @Nullable String supportPhone,
        @Nullable String supportEmail,
        @Schema(example = "Europe/Berlin") String defaultTimeZone,
        @Schema(example = "DE-SN") String defaultHolidayRegion,
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") String defaultLanguage,
        @Nullable UUID defaultWorkScheduleId,
        AttendancePolicySettings attendance,
        LeavePolicySettings leave,
        SecurityPolicySettings security,
        Instant updatedAt,
        long version) {
}
