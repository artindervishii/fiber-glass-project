package com.fiberglassaa.common.error;

import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Business or access error mapped by {@link GlobalExceptionHandler} to a problem response.
 * The message becomes {@code detail}: keep it free of personal data.
 */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final List<ApiFieldError> fieldErrors;
    private final @Nullable Integer remainingAttempts;
    private final @Nullable Long retryAfterSeconds;
    private final @Nullable String mfaChallengeToken;
    private final @Nullable Instant mfaChallengeExpiresAt;

    public ApiException(ErrorCode code) {
        this(code, null, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail) {
        this(code, detail, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors) {
        this(code, detail, fieldErrors, null, null, null, null);
    }

    private ApiException(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors,
                         @Nullable Integer remainingAttempts, @Nullable Long retryAfterSeconds,
                         @Nullable String mfaChallengeToken, @Nullable Instant mfaChallengeExpiresAt) {
        super(detail != null ? detail : code.title(), null, false, false);
        this.code = code;
        this.fieldErrors = List.copyOf(fieldErrors);
        this.remainingAttempts = remainingAttempts;
        this.retryAfterSeconds = retryAfterSeconds;
        this.mfaChallengeToken = mfaChallengeToken;
        this.mfaChallengeExpiresAt = mfaChallengeExpiresAt;
    }

    public static ApiException notFound(String detail) {
        return new ApiException(ErrorCode.NOT_FOUND, detail);
    }

    public static ApiException forbidden() {
        return new ApiException(ErrorCode.FORBIDDEN);
    }

    public static ApiException conflict(String detail) {
        return new ApiException(ErrorCode.CONFLICT, detail);
    }

    public static ApiException invalidField(String field, FieldErrorCode fieldCode) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, null, List.of(new ApiFieldError(field, fieldCode)));
    }

    public static ApiException notImplemented() {
        return new ApiException(ErrorCode.NOT_IMPLEMENTED);
    }

    /** AUTH_INVALID_CREDENTIALS, with the attempts left before a lock when the caller should see them. */
    public static ApiException invalidCredentials(@Nullable Integer remainingAttempts) {
        return new ApiException(ErrorCode.AUTH_INVALID_CREDENTIALS, null, List.of(), remainingAttempts, null, null,
                null);
    }

    /** AUTH_MFA_INVALID, with the attempts left on this sign-in when the caller should see them (0: start again). */
    public static ApiException mfaInvalid(@Nullable Integer remainingAttempts) {
        return new ApiException(ErrorCode.AUTH_MFA_INVALID, null, List.of(), remainingAttempts, null, null, null);
    }

    /** AUTH_MFA_REQUIRED on login: the password was right; the second step goes with this challenge token. */
    public static ApiException mfaRequired(String challengeToken, Instant expiresAt) {
        return new ApiException(ErrorCode.AUTH_MFA_REQUIRED, null, List.of(), null, null, challengeToken, expiresAt);
    }

    /** An error with a {@code Retry-After} header (RATE_LIMITED, AUTH_ACCOUNT_LOCKED). */
    public static ApiException retryAfter(ErrorCode code, long seconds) {
        return new ApiException(code, null, List.of(), null, Math.max(1, seconds), null, null);
    }

    public ErrorCode code() {
        return code;
    }

    public List<ApiFieldError> fieldErrors() {
        return fieldErrors;
    }

    public @Nullable Integer remainingAttempts() {
        return remainingAttempts;
    }

    public @Nullable Long retryAfterSeconds() {
        return retryAfterSeconds;
    }

    public @Nullable String mfaChallengeToken() {
        return mfaChallengeToken;
    }

    public @Nullable Instant mfaChallengeExpiresAt() {
        return mfaChallengeExpiresAt;
    }

    /** Detail as given by the thrower, or null when only the code's title applies. */
    public @Nullable String detail() {
        return getMessage().equals(code.title()) ? null : getMessage();
    }
}
