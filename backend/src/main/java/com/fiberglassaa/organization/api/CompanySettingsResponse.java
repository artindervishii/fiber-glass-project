package com.fiberglassaa.organization.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record CompanySettingsResponse(
        @Schema(example = "fiberglass-aa GmbH") String companyName,
        @Schema(example = "Leipzig") @Nullable String companyCity,
        @Schema(description = "Contact phone of the company.") @Nullable String supportPhone,
        @Schema(description = "Contact email of the company.") @Nullable String supportEmail,
        @Schema(example = "Amtsgericht Leipzig HRB 12345") @Nullable String commercialRegister,
        @Schema(example = "Torgauer Straße 231") @Nullable String addressStreet,
        @Schema(example = "04347") @Nullable String addressPostcode,
        @Schema(description = "ISO 3166-1 alpha-2; the city is companyCity.", example = "DE") @Nullable String addressCountry,
        @Schema(example = "Europe/Berlin") String defaultTimeZone,
        @Schema(example = "DE-SN") String defaultHolidayRegion,
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") String defaultLanguage,
        @Nullable UUID defaultWorkScheduleId,
        AttendancePolicySettings attendance,
        LeavePolicySettings leave,
        SecurityPolicySettings security,
        WorkReminderSettings workReminders,
        @Schema(description = "The logo, if one was uploaded (GET /company-settings/logo).")
        @Nullable CompanyLogoResponse logo,
        Instant updatedAt,
        long version) {
}
