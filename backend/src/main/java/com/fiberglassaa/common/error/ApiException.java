package com.fiberglassaa.common.error;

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

    public ApiException(ErrorCode code) {
        this(code, null, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail) {
        this(code, detail, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors) {
        this(code, detail, fieldErrors, null, null);
    }

    private ApiException(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors,
                         @Nullable Integer remainingAttempts, @Nullable Long retryAfterSeconds) {
        super(detail != null ? detail : code.title(), null, false, false);
        this.code = code;
        this.fieldErrors = List.copyOf(fieldErrors);
        this.remainingAttempts = remainingAttempts;
        this.retryAfterSeconds = retryAfterSeconds;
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
        return new ApiException(ErrorCode.AUTH_INVALID_CREDENTIALS, null, List.of(), remainingAttempts, null);
    }

    /** An error with a {@code Retry-After} header (RATE_LIMITED, AUTH_ACCOUNT_LOCKED). */
    public static ApiException retryAfter(ErrorCode code, long seconds) {
        return new ApiException(code, null, List.of(), null, Math.max(1, seconds));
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

    /** Detail as given by the thrower, or null when only the code's title applies. */
    public @Nullable String detail() {
        return getMessage().equals(code.title()) ? null : getMessage();
    }
}
