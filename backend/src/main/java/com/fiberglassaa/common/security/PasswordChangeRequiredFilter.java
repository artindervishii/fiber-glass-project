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
 * While the access token says the password must be changed (a temporary password), only the auth endpoints work,
 * except managing two-step sign-in, which waits until the password is changed; everything else answers 403
 * AUTH_PASSWORD_CHANGE_REQUIRED. Likewise a dashboard session that must still set up two-step sign-in gets 403
 * AUTH_MFA_SETUP_REQUIRED outside /auth.
 * Registered inside the security chain only (not a bean, so not a servlet filter as well).
 */
public class PasswordChangeRequiredFilter extends OncePerRequestFilter {

    private static final String AUTH_PATH = ApiPaths.V1 + "/auth/";
    private static final String MFA_PATH = AUTH_PATH + "mfa/";
    /** Public: it finishes a sign-in with a challenge token, before there is a session. */
    private static final String MFA_VERIFY_PATH = MFA_PATH + "verify";

    private final ProblemWriter writer;

    public PasswordChangeRequiredFilter(ProblemWriter writer) {
        this.writer = writer;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof CurrentUserAuthentication current) {
            String path = request.getRequestURI().substring(request.getContextPath().length());
            boolean authPath = path.startsWith(AUTH_PATH);
            boolean mfaManagement = path.startsWith(MFA_PATH) && !path.equals(MFA_VERIFY_PATH);
            if ((!authPath || mfaManagement) && Boolean.TRUE.equals(
                    current.getCredentials().getClaimAsBoolean(JwtClaims.PASSWORD_CHANGE_REQUIRED))) {
                writer.write(request, response, ErrorCode.AUTH_PASSWORD_CHANGE_REQUIRED);
                return;
            }
            if (!authPath && Boolean.TRUE.equals(
                    current.getCredentials().getClaimAsBoolean(JwtClaims.MFA_SETUP_REQUIRED))) {
                writer.write(request, response, ErrorCode.AUTH_MFA_SETUP_REQUIRED);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
