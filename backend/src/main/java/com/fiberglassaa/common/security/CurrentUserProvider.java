package com.fiberglassaa.common.security;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Reads the authenticated caller from the security context. */
@Component
public class CurrentUserProvider {

    public Optional<CurrentUser> find() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof CurrentUser user) {
            return Optional.of(user);
        }
        return Optional.empty();
    }

    /** The caller, or 401 AUTH_TOKEN_INVALID when the request is not authenticated. */
    public CurrentUser current() {
        return find().orElseThrow(() -> new ApiException(ErrorCode.AUTH_TOKEN_INVALID));
    }
}
