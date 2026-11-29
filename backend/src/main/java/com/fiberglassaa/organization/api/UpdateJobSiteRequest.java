package com.fiberglassaa.organization.api;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record UpdateJobSiteRequest(
        @NotBlank @Size(max = 150) String name,
        @Nullable @Size(max = 255) String description,
        @Nullable @Size(max = 255) String addressLine,
        @Nullable @Size(max = 20) String postalCode,
        @Nullable @Size(max = 100) String city,
        @Nullable @Pattern(regexp = "^[A-Z]{2}$") String countryCode,
        @Nullable @DecimalMin("-90") @DecimalMax("90") Double latitude,
        @Nullable @DecimalMin("-180") @DecimalMax("180") Double longitude,
        @NotNull Boolean active,
        @NotNull Long version) {
}
