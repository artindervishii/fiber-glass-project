package com.fiberglassaa.common.security;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.error.ErrorCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * While the access token says the password must be changed (after an admin reset), only the auth
 * endpoints work; everything else answers 403 AUTH_PASSWORD_CHANGE_REQUIRED. Likewise a dashboard session
 * that must still set up two-step sign-in gets 403 AUTH_MFA_REQUIRED (without a challenge token) outside /auth.
 * Registered inside the security chain only (not a bean, so not a servlet filter as well).
 */
public class PasswordChangeRequiredFilter extends OncePerRequestFilter {

    private static final String AUTH_PATH = ApiPaths.V1 + "/auth/";

    private final ProblemWriter writer;

    public PasswordChangeRequiredFilter(ProblemWriter writer) {
        this.writer = writer;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof CurrentUserAuthentication current
                && !request.getRequestURI().startsWith(request.getContextPath() + AUTH_PATH)) {
            if (Boolean.TRUE.equals(current.getCredentials().getClaimAsBoolean(JwtClaims.PASSWORD_CHANGE_REQUIRED))) {
                writer.write(request, response, ErrorCode.AUTH_PASSWORD_CHANGE_REQUIRED);
                return;
            }
            if (Boolean.TRUE.equals(current.getCredentials().getClaimAsBoolean(JwtClaims.MFA_SETUP_REQUIRED))) {
                writer.write(request, response, ErrorCode.AUTH_MFA_REQUIRED);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
