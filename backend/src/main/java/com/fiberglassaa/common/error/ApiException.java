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

    public ApiException(ErrorCode code) {
        this(code, null, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail) {
        this(code, detail, List.of());
    }

    public ApiException(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors) {
        super(detail != null ? detail : code.title(), null, false, false);
        this.code = code;
        this.fieldErrors = List.copyOf(fieldErrors);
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

    public ErrorCode code() {
        return code;
    }

    public List<ApiFieldError> fieldErrors() {
        return fieldErrors;
    }

    /** Detail as given by the thrower, or null when only the code's title applies. */
    public @Nullable String detail() {
        return getMessage().equals(code.title()) ? null : getMessage();
    }
}
