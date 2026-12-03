package com.fiberglassaa.identity.api;

import com.fiberglassaa.common.api.Languages;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Creates the employee and their login account. Omitted settings use the company defaults.")
public record CreateEmployeeRequest(
        @Schema(example = "FG-1042") @NotBlank @Size(max = 30) @Pattern(regexp = "^[A-Za-z0-9._-]+$") String employeeNumber,
        @Schema(example = "Arben") @NotBlank @Size(max = 100) String firstName,
        @Schema(example = "Krasniqi") @NotBlank @Size(max = 100) String lastName,
        @Schema(description = "Contact and login email.", example = "arben.krasniqi@example.com")
        @Nullable @Email @Size(max = 254) String email,
        @Nullable @Size(max = 50) String phone,
        @Nullable @Size(max = 150) String jobTitle,
        @Schema(example = "Europe/Berlin") @Nullable @Size(max = 64) String timeZone,
        @Schema(example = "DE-SN") @Nullable @Pattern(regexp = "^[A-Z]{2}(-[A-Z0-9]{1,3})?$") String holidayRegion,
        @Nullable UUID workScheduleId,
        @Nullable UUID teamId,
        @Nullable LocalDate hiredOn,
        @Schema(description = "Role codes; defaults to [EMPLOYEE].") @Nullable List<@NotBlank String> roles,
        @Schema(allowableValues = {"en", "de", "sq"}) @Nullable @Pattern(regexp = Languages.PATTERN) String language,
        @Schema(description = "ONE_TIME_PASSWORD (default when absent) returns a one-time password; INVITATION emails "
                + "a set-password link to `email` (then required) and returns no password.")
        @Nullable OnboardingMethod onboarding) {
}
