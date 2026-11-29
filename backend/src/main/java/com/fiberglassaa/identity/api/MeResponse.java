package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.api.IdName;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.DayOfWeek;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Profile of the signed-in employee. Company-managed fields are read-only for the employee.")
public record MeResponse(
        @Schema(description = "User (account) ID.") UUID id,
        UUID employeeId,
        @Schema(example = "FG-2041") String employeeNumber,
        @Schema(example = "Arben") String firstName,
        @Schema(example = "Krasniqi") String lastName,
        @Schema(example = "Arben Krasniqi") String displayName,
        @Schema(example = "arben.krasniqi@example.com") @Nullable String email,
        @Schema(example = "+49 151 12345678") @Nullable String phone,
        @Schema(example = "Fiber Optic Technician") @Nullable String jobTitle,
        @Nullable IdName team,
        @Nullable SupervisorRef supervisor,
        @Schema(description = "Contracted minutes per week from the work schedule.", example = "2400")
        int contractedWeeklyMinutes,
        @Schema(description = "Days with a target in the work schedule (\"Mon – Fri\").", example = "[\"MONDAY\",\"TUESDAY\",\"WEDNESDAY\",\"THURSDAY\",\"FRIDAY\"]")
        List<DayOfWeek> contractedWorkDays,
        CompanyInfo company,
        @Schema(description = "IANA time zone used for the employee's working days.", example = "Europe/Berlin")
        String timeZone,
        @Schema(allowableValues = {"en", "de", "sq"}, example = "de") String language,
        NotificationPreferences notificationPreferences,
        @Schema(description = "Role codes, e.g. EMPLOYEE, SUPERVISOR.") List<String> roles) {
}
