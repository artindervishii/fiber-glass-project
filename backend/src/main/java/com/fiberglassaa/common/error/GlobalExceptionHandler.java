package com.fiberglassaa.common.error;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.BindException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingPathVariableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.core.JacksonException;

/**
 * Turns every exception raised by a controller into an RFC 9457 problem response.
 * Exception messages are never copied into responses; only our own {@link ApiException} details are.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    /**
     * Unique indexes whose violation names a request field. Services check these first; the index only catches two
     * requests racing each other.
     */
    private static final Map<String, String> UNIQUE_FIELDS = Map.of("ux_users_email", "email",
            "ux_employees_email", "email", "ux_employees_number_ci", "employeeNumber");

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiProblem> handleApi(ApiException ex, HttpServletRequest request) {
        if (ex.code().status().is5xxServerError()) {
            log.error("API error {}", ex.code());
        } else {
            log.debug("API error {}", ex.code());
        }
        return ProblemResponses.entity(ex, request);
    }

    @ExceptionHandler(BindException.class)
    ResponseEntity<ApiProblem> handleBind(BindException ex, HttpServletRequest request) {
        List<ApiFieldError> errors = new ArrayList<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            errors.add(new ApiFieldError(fieldError.getField(), codeFor(fieldError)));
        }
        ex.getBindingResult().getGlobalErrors().forEach(error ->
                errors.add(new ApiFieldError(error.getObjectName(), FieldErrorCode.INVALID)));
        return validation(errors, request);
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<ApiProblem> handleMethodValidation(HandlerMethodValidationException ex, HttpServletRequest request) {
        List<ApiFieldError> errors = new ArrayList<>();
        ex.getParameterValidationResults().forEach(result -> {
            String name = result.getMethodParameter().getParameterName();
            for (MessageSourceResolvable error : result.getResolvableErrors()) {
                String field = error instanceof FieldError fieldError ? fieldError.getField() : name;
                errors.add(new ApiFieldError(field != null ? field : "request", codeFor(error)));
            }
        });
        return validation(errors, request);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ApiProblem> handleConstraintViolation(ConstraintViolationException ex, HttpServletRequest request) {
        List<ApiFieldError> errors = ex.getConstraintViolations().stream()
                .map(violation -> new ApiFieldError(lastPathNode(violation), codeFor(violation)))
                .toList();
        return validation(errors, request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiProblem> handleNotReadable(HttpMessageNotReadableException ex, HttpServletRequest request) {
        List<ApiFieldError> errors = new ArrayList<>();
        if (ex.getCause() instanceof JacksonException jackson) {
            String path = jsonPath(jackson);
            if (!path.isEmpty()) {
                errors.add(new ApiFieldError(path, FieldErrorCode.INVALID_FORMAT));
            }
        }
        return ProblemResponses.entity(ErrorCode.VALIDATION_FAILED, "The request body could not be read.", errors, request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiProblem> handleTypeMismatch(MethodArgumentTypeMismatchException ex, HttpServletRequest request) {
        return validation(List.of(new ApiFieldError(ex.getName(), FieldErrorCode.INVALID_FORMAT)), request);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    ResponseEntity<ApiProblem> handleMissingParameter(MissingServletRequestParameterException ex,
                                                      HttpServletRequest request) {
        return validation(List.of(new ApiFieldError(ex.getParameterName(), FieldErrorCode.REQUIRED)), request);
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    ResponseEntity<ApiProblem> handleMissingPart(MissingServletRequestPartException ex, HttpServletRequest request) {
        return validation(List.of(new ApiFieldError(ex.getRequestPartName(), FieldErrorCode.REQUIRED)), request);
    }

    @ExceptionHandler(MissingPathVariableException.class)
    ResponseEntity<ApiProblem> handleMissingPathVariable(MissingPathVariableException ex, HttpServletRequest request) {
        return validation(List.of(new ApiFieldError(ex.getVariableName(), FieldErrorCode.REQUIRED)), request);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ApiProblem> handleUploadTooLarge(MaxUploadSizeExceededException ex, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.DOCUMENT_TOO_LARGE, null, List.of(), request);
    }

    @ExceptionHandler({NoResourceFoundException.class, NoHandlerFoundException.class})
    ResponseEntity<ApiProblem> handleNoHandler(Exception ex, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.NOT_FOUND, "No endpoint for this path.", List.of(), request);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ApiProblem> handleMethod(HttpRequestMethodNotSupportedException ex, HttpServletRequest request) {
        return withStatus(HttpStatus.METHOD_NOT_ALLOWED, "This HTTP method is not supported for the path.", request);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ApiProblem> handleMediaType(HttpMediaTypeNotSupportedException ex, HttpServletRequest request) {
        return withStatus(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "This content type is not supported.", request);
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    ResponseEntity<ApiProblem> handleNotAcceptable(HttpMediaTypeNotAcceptableException ex, HttpServletRequest request) {
        return withStatus(HttpStatus.NOT_ACCEPTABLE, "The requested response type is not available.", request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiProblem> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.FORBIDDEN, null, List.of(), request);
    }

    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ApiProblem> handleAuthentication(AuthenticationException ex, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.AUTH_TOKEN_INVALID, null, List.of(), request);
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ApiProblem> handleOptimisticLock(OptimisticLockingFailureException ex, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.CONFLICT, "The resource was changed by someone else. Reload it.",
                List.of(), request);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiProblem> handleIntegrity(DataIntegrityViolationException ex, HttpServletRequest request) {
        String constraint = constraintName(ex);
        log.warn("Data integrity violation: {} ({})", ex.getClass().getSimpleName(), constraint);
        String field = constraint == null ? null : UNIQUE_FIELDS.get(constraint);
        List<ApiFieldError> fieldErrors = field == null ? List.of()
                : List.of(new ApiFieldError(field, FieldErrorCode.NOT_ALLOWED));
        return ProblemResponses.entity(ErrorCode.CONFLICT, "The change conflicts with existing data.", fieldErrors,
                request);
    }

    /** The violated constraint's name, when the database reported one. */
    private static @Nullable String constraintName(Throwable ex) {
        for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
            if (cause instanceof org.hibernate.exception.ConstraintViolationException violation) {
                String name = violation.getConstraintName();
                return name == null ? null : name.toLowerCase(Locale.ROOT);
            }
        }
        return null;
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiProblem> handleUnexpected(Exception ex, HttpServletRequest request) {
        log.error("Unexpected error", ex);
        return ProblemResponses.entity(ErrorCode.INTERNAL_ERROR, null, List.of(), request);
    }

    private static ResponseEntity<ApiProblem> validation(List<ApiFieldError> errors, HttpServletRequest request) {
        return ProblemResponses.entity(ErrorCode.VALIDATION_FAILED, null, errors, request);
    }

    /** 405/406/415 have no code of their own: they only happen to a misbehaving client. */
    private static ResponseEntity<ApiProblem> withStatus(HttpStatus status, String detail, HttpServletRequest request) {
        ApiProblem problem = ProblemResponses.problem(ErrorCode.VALIDATION_FAILED, detail, List.of(), request)
                .withStatus(status.value());
        return ResponseEntity.status(status).contentType(ProblemResponses.PROBLEM_JSON).body(problem);
    }

    private static FieldErrorCode codeFor(MessageSourceResolvable error) {
        if (error instanceof FieldError fieldError) {
            if (fieldError.isBindingFailure()) {
                return FieldErrorCode.INVALID_FORMAT;
            }
            try {
                return codeFor(fieldError.unwrap(ConstraintViolation.class));
            } catch (IllegalArgumentException notAViolation) {
                log.trace("Field error without constraint violation: {}", fieldError.getCode());
            }
        }
        String[] codes = error.getCodes();
        String constraint = codes == null || codes.length == 0 ? "" : codes[codes.length - 1];
        return codeForConstraint(constraint, null, Map.of());
    }

    private static FieldErrorCode codeFor(ConstraintViolation<?> violation) {
        String constraint = violation.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName();
        return codeForConstraint(constraint, violation.getInvalidValue(),
                violation.getConstraintDescriptor().getAttributes());
    }

    static FieldErrorCode codeForConstraint(String constraint, @Nullable Object value, Map<String, Object> attributes) {
        return switch (constraint) {
            case "NotNull", "NotBlank", "NotEmpty" -> FieldErrorCode.REQUIRED;
            case "Size", "Length" -> isShorterThanMin(value, attributes) ? FieldErrorCode.TOO_SHORT : FieldErrorCode.TOO_LONG;
            case "Min", "DecimalMin", "Positive", "PositiveOrZero" -> FieldErrorCode.TOO_SMALL;
            case "Max", "DecimalMax", "Negative", "NegativeOrZero" -> FieldErrorCode.TOO_LARGE;
            case "Pattern", "Email", "Digits" -> FieldErrorCode.INVALID_FORMAT;
            case "Past", "PastOrPresent", "Future", "FutureOrPresent", "Null", "AssertTrue", "AssertFalse" ->
                    FieldErrorCode.NOT_ALLOWED;
            default -> FieldErrorCode.INVALID;
        };
    }

    private static boolean isShorterThanMin(@Nullable Object value, Map<String, Object> attributes) {
        int length;
        if (value == null) {
            return true;
        } else if (value instanceof CharSequence text) {
            length = text.length();
        } else if (value instanceof Collection<?> collection) {
            length = collection.size();
        } else if (value instanceof Map<?, ?> map) {
            length = map.size();
        } else {
            return false;
        }
        return attributes.get("min") instanceof Integer min && length < min;
    }

    private static String lastPathNode(ConstraintViolation<?> violation) {
        String path = violation.getPropertyPath().toString();
        int firstDot = path.indexOf('.');
        // Method-parameter paths look like "method.arg"; drop the method name.
        return firstDot >= 0 ? path.substring(firstDot + 1) : path;
    }

    private static String jsonPath(JacksonException exception) {
        StringBuilder path = new StringBuilder();
        for (JacksonException.Reference reference : exception.getPath()) {
            if (reference.getPropertyName() != null) {
                if (!path.isEmpty()) {
                    path.append('.');
                }
                path.append(reference.getPropertyName());
            } else if (reference.getIndex() >= 0) {
                path.append('[').append(reference.getIndex()).append(']');
            }
        }
        return path.toString();
    }
}
