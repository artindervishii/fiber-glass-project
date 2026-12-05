package com.fiberglassaa.qualifications.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

@Schema(description = "A qualification type. The name is unique (ignoring case) among all types.")
public record QualificationTypeRequest(
        @Schema(example = "First aider") @NotBlank @Size(max = 120) String name,
        @Nullable @Size(max = 500) String description,
        @Schema(description = "Usual validity; the dashboard pre-fills the expiry date with it. The server never "
                + "invents an expiry date.", example = "24")
        @Nullable @Min(1) @Max(240) Integer defaultValidityMonths,
        @Schema(description = "How many days before the expiry date a qualification counts as EXPIRING_SOON. "
                + "Absent means 30.", example = "30")
        @Nullable @Min(0) @Max(365) Integer reminderDays,
        @Schema(description = "Absent means true. Inactive types keep their records but get no new ones.")
        @Nullable Boolean active,
        @Schema(description = "Required when updating: the version this edit is based on.") @Nullable Long version) {
}
