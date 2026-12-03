package com.fiberglassaa.organization;

import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Company info and defaults for new employees. */
public record CompanyProfile(
        String companyName,
        @Nullable String companyCity,
        @Nullable String supportPhone,
        @Nullable String supportEmail,
        String defaultTimeZone,
        String defaultHolidayRegion,
        String defaultLanguage,
        @Nullable UUID defaultWorkScheduleId,
        @Nullable String commercialRegister,
        @Nullable String addressStreet,
        @Nullable String addressPostcode,
        @Nullable String addressCountry) {
}
