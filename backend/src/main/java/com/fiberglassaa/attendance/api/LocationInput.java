package com.fiberglassaa.attendance.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

@Schema(description = "Location captured at WORK_START / WORK_STOP. Coordinates only when CAPTURED.")
public record LocationInput(
        @NotNull LocationStatus status,
        @Schema(example = "51.36121") @Nullable @DecimalMin("-90") @DecimalMax("90") Double latitude,
        @Schema(example = "12.36342") @Nullable @DecimalMin("-180") @DecimalMax("180") Double longitude,
        @Schema(example = "12.5") @Nullable @PositiveOrZero Double accuracyMeters,
        @Schema(description = "Reverse-geocoded address if the device had one.", example = "Georg-Schumann-Straße 118, Leipzig")
        @Nullable @Size(max = 255) String address) {
}
