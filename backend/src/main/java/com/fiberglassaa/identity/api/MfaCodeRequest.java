package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

@Schema(description = "A current code from the authenticator app.")
public record MfaCodeRequest(
        @Schema(example = "492039") @NotBlank @Pattern(regexp = "^ *[0-9]{3} ?[0-9]{3} *$") String code) {
}
