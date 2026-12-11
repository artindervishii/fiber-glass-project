package com.fiberglassaa.organization.api;

import com.fiberglassaa.common.api.Languages;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record UpdateCompanySettingsRequest(
        @NotBlank @Size(max = 200) String companyName,
        @Nullable @Size(max = 100) String companyCity,
        @Nullable @Size(max = 50) String supportPhone,
        @Nullable @Email @Size(max = 254) String supportEmail,
        @Schema(description = "Absent: unchanged; empty clears it. Same for the address fields.")
        @Nullable @Size(max = 100) String commercialRegister,
        @Nullable @Size(max = 200) String addressStreet,
        @Nullable @Size(max = 20) String addressPostcode,
        @Schema(description = "ISO 3166-1 alpha-2, e.g. DE.") @Nullable @Pattern(regexp = "^([A-Z]{2})?$")
        String addressCountry,
        @NotBlank @Size(max = 64) String defaultTimeZone,
        @NotBlank @Pattern(regexp = "^[A-Z]{2}(-[A-Z0-9]{1,3})?$") String defaultHolidayRegion,
        @NotBlank @Pattern(regexp = Languages.PATTERN) String defaultLanguage,
        @Nullable UUID defaultWorkScheduleId,
        @NotNull @Valid AttendancePolicySettings attendance,
        @NotNull @Valid LeavePolicySettings leave,
        @Schema(description = "Absent: unchanged.")
        @Nullable @Valid SecurityPolicySettings security,
        @Schema(description = "Absent: unchanged.")
        @Nullable @Valid WorkReminderSettings workReminders,
        @NotNull Long version) {
}
