package com.fiberglassaa.common.error;

import com.fiberglassaa.common.web.RequestIds;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.jspecify.annotations.Nullable;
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
                RequestIds.current(request), List.copyOf(fieldErrors));
    }

    public static ResponseEntity<ApiProblem> entity(ErrorCode code, @Nullable String detail,
                                                    List<ApiFieldError> fieldErrors,
                                                    @Nullable HttpServletRequest request) {
        return ResponseEntity.status(code.status())
                .contentType(PROBLEM_JSON)
                .body(problem(code, detail, fieldErrors, request));
    }
}
