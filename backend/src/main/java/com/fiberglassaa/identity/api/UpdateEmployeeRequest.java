package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Replaces the editable employee data. The employee number cannot change.")
public record UpdateEmployeeRequest(
        @NotBlank @Size(max = 100) String firstName,
        @NotBlank @Size(max = 100) String lastName,
        @Nullable @Email @Size(max = 254) String email,
        @Nullable @Size(max = 50) String phone,
        @Nullable @Size(max = 150) String jobTitle,
        @NotBlank @Size(max = 64) String timeZone,
        @NotBlank @Pattern(regexp = "^[A-Z]{2}(-[A-Z0-9]{1,3})?$") String holidayRegion,
        @NotNull UUID workScheduleId,
        @Nullable LocalDate hiredOn,
        @Nullable LocalDate leftOn,
        @Schema(description = "Version from the last read.") @NotNull Long version) {
}
