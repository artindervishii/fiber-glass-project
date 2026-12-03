package com.fiberglassaa.common.error;

import com.fiberglassaa.common.web.RequestIds;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/** Builds problem documents; shared by the MVC exception handler and the security handlers. */
public final class ProblemResponses {

    public static final MediaType PROBLEM_JSON = MediaType.APPLICATION_PROBLEM_JSON;

    private ProblemResponses() {
    }

    public static ApiProblem problem(ErrorCode code, @Nullable String detail, List<ApiFieldError> fieldErrors,
                                     @Nullable HttpServletRequest request) {
        return new ApiProblem(code.typeUri(), code.title(), code.status().value(), code, detail,
                RequestIds.current(request), List.copyOf(fieldErrors), null, null, null);
    }

    public static ResponseEntity<ApiProblem> entity(ErrorCode code, @Nullable String detail,
                                                    List<ApiFieldError> fieldErrors,
                                                    @Nullable HttpServletRequest request) {
        return ResponseEntity.status(code.status())
                .contentType(PROBLEM_JSON)
                .body(problem(code, detail, fieldErrors, request));
    }

    public static ResponseEntity<ApiProblem> entity(ApiException exception, @Nullable HttpServletRequest request) {
        ErrorCode code = exception.code();
        ApiProblem problem = new ApiProblem(code.typeUri(), code.title(), code.status().value(), code,
                exception.detail(), RequestIds.current(request), exception.fieldErrors(),
                exception.remainingAttempts(), exception.mfaChallengeToken(), exception.mfaChallengeExpiresAt());
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(code.status()).contentType(PROBLEM_JSON);
        if (exception.retryAfterSeconds() != null) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(exception.retryAfterSeconds()));
        }
        return builder.body(problem);
    }
}
