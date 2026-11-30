package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ChangePasswordRequest;
import com.fiberglassaa.auth.api.LoginRequest;
import com.fiberglassaa.auth.api.LogoutRequest;
import com.fiberglassaa.auth.api.RefreshRequest;
import com.fiberglassaa.auth.api.TokenResponse;
import com.fiberglassaa.common.api.ApiPaths;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/auth")
@Tag(name = "Auth", description = "Login, token refresh, logout and password change.")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/login")
    @SecurityRequirements
    @Operation(summary = "Log in with employee number or email",
            description = "Errors: AUTH_INVALID_CREDENTIALS (with remainingAttempts when 3 or fewer remain), "
                    + "AUTH_ACCOUNT_LOCKED (Retry-After), AUTH_ACCOUNT_DISABLED, RATE_LIMITED (Retry-After).")
    public TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return auth.login(request, http.getRemoteAddr());
    }

    @PostMapping("/refresh")
    @SecurityRequirements
    @Operation(summary = "Exchange a refresh token for new tokens",
            description = "Rotates the refresh token. Reusing an old one revokes the device's token family "
                    + "(AUTH_REFRESH_INVALID); a retry within a few seconds of a rotation whose new token was never "
                    + "used is accepted.")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return auth.refresh(request);
    }

    @PostMapping("/logout")
    @SecurityRequirements
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Revoke a refresh token", description = "Always 204, also for unknown tokens.")
    public void logout(@Valid @RequestBody LogoutRequest request) {
        auth.logout(request.refreshToken());
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Change the own password",
            description = "Wrong current password: VALIDATION_FAILED with fieldErrors[currentPassword]. Revokes the "
                    + "user's other sessions. Call /auth/refresh afterwards for an access token without the forced change.")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        auth.changePassword(request);
    }
}
