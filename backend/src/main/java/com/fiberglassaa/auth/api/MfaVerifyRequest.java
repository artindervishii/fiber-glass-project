package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

@Schema(description = "Second sign-in step: the challenge token from AUTH_MFA_REQUIRED plus either a code from the "
        + "authenticator app or one of the recovery codes (exactly one of the two).")
public record MfaVerifyRequest(
        @NotBlank @Size(max = 100) String challengeToken,
        @Schema(description = "6-digit code from the authenticator app.", example = "492039")
        @Nullable @Pattern(regexp = "^ *[0-9]{3} ?[0-9]{3} *$") String code,
        @Schema(description = "One of the one-time recovery codes; it is used up.", example = "7KQ4M-X2PRT")
        @Nullable @Size(max = 20) String recoveryCode) {
}
