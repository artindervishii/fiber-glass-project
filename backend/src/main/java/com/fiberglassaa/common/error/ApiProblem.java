package com.fiberglassaa.common.error;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * RFC 9457 problem document returned as {@code application/problem+json} for every error.
 * {@code detail} is for developers only: the app shows localized text for {@code code}.
 */
@Schema(name = "Problem", description = "Error response (RFC 9457).")
public record ApiProblem(
        @Schema(example = "urn:fiberglass-aa:problem:validation-failed")
        String type,
        @Schema(example = "The request is invalid.")
        String title,
        @Schema(example = "400")
        int status,
        @Schema(example = "VALIDATION_FAILED")
        ErrorCode code,
        @Schema(description = "Developer-facing explanation. Never shown to users.")
        @Nullable String detail,
        @Schema(description = "Request ID to quote when reporting the problem.", example = "4f1c2a0e9b7d4c35")
        String reference,
        List<ApiFieldError> fieldErrors,
        @Schema(description = "AUTH_INVALID_CREDENTIALS only: attempts left before a temporary lock, sent when 3 or fewer remain.",
                example = "3")
        @Nullable Integer remainingAttempts) {

    public ApiProblem withStatus(int newStatus) {
        return new ApiProblem(type, title, newStatus, code, detail, reference, fieldErrors, remainingAttempts);
    }
}
