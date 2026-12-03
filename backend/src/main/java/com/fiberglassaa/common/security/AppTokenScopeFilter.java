package com.fiberglassaa.common.security;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.error.ErrorCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.regex.Pattern;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Tokens of the employee app (client type MOBILE, or none) reach only the app's own API: sign-in ({@code /auth}),
 * self-service ({@code /me}) and the content of a document, where the document's own rules apply. Everything
 * else under the API answers FORBIDDEN: management needs a dashboard (WEB) session, which has passed two-step
 * sign-in whenever the company policy asks for it, so a password alone never reaches it.
 */
public class AppTokenScopeFilter extends OncePerRequestFilter {

    private static final String API = ApiPaths.V1;
    private static final Pattern DOCUMENT_CONTENT = Pattern.compile("/documents/[^/]+/content");

    private final ProblemWriter writer;

    public AppTokenScopeFilter(ProblemWriter writer) {
        this.writer = writer;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof CurrentUserAuthentication current && !JwtClaims.CLIENT_TYPE_WEB.equals(
                current.getCredentials().getClaimAsString(JwtClaims.CLIENT_TYPE))) {
            String path = request.getRequestURI().substring(request.getContextPath().length());
            if (path.startsWith(API + "/") && !appPath(request.getMethod(), path.substring(API.length()))) {
                writer.write(request, response, ErrorCode.FORBIDDEN);
                return;
            }
        }
        chain.doFilter(request, response);
    }

    /** Whether the employee app may call this path (relative to the API base path). */
    static boolean appPath(String method, String path) {
        return path.startsWith("/auth/") || path.equals("/me") || path.startsWith("/me/")
                || ("GET".equals(method) && DOCUMENT_CONTENT.matcher(path).matches());
    }
}
