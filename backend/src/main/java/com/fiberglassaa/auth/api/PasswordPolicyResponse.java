package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "The rules for new passwords, for the hints on every form that sets one. Beyond the length, "
        + "easily guessed passwords are refused with fieldErrors INVALID: common passwords and words (also with "
        + "digits or symbols around them), one repeated character, runs such as 12345678, and the person's own "
        + "employee number, email name, first or last name.")
public record PasswordPolicyResponse(
        @Schema(description = "Shortest password (Settings › Security).", example = "8") int minLength,
        @Schema(description = "Longest password; also at most 72 bytes of UTF-8 (TOO_LONG).", example = "64")
        int maxLength,
        @Schema(description = "How long a password-reset link works, in minutes.", example = "60")
        long resetLinkValidMinutes) {
}
