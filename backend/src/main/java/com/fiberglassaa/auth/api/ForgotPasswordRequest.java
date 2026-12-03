package com.fiberglassaa.auth.api;

import com.fiberglassaa.common.api.Languages;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record ForgotPasswordRequest(
        @Schema(description = "Email address or employee number, like at login. The link goes to the account's email.",
                example = "anna.weber@example.com")
        @NotBlank @Size(max = 254) String login,
        @Schema(description = "Ignored when the account has a language set; otherwise the email's language.",
                allowableValues = {"en", "de", "sq"}, example = "de")
        @Nullable @Pattern(regexp = Languages.PATTERN) String language) {
}
