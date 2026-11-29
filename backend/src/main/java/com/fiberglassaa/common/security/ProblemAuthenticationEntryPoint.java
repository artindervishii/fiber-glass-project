package com.fiberglassaa.common.security;

import com.fiberglassaa.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

/** 401 as problem+json: AUTH_TOKEN_EXPIRED for an expired access token, AUTH_TOKEN_INVALID otherwise. */
@Component
public class ProblemAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private final ProblemWriter writer;

    public ProblemAuthenticationEntryPoint(ProblemWriter writer) {
        this.writer = writer;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException exception)
            throws IOException {
        ErrorCode code = isExpired(exception) ? ErrorCode.AUTH_TOKEN_EXPIRED : ErrorCode.AUTH_TOKEN_INVALID;
        response.setHeader("WWW-Authenticate", code == ErrorCode.AUTH_TOKEN_EXPIRED
                ? "Bearer error=\"invalid_token\", error_description=\"expired\""
                : "Bearer");
        writer.write(request, response, code);
    }

    private static boolean isExpired(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof JwtValidationException validation) {
                return validation.getErrors().stream()
                        .anyMatch(error -> JwtConfig.TOKEN_EXPIRED_ERROR.equals(error.getErrorCode()));
            }
        }
        return false;
    }
}
