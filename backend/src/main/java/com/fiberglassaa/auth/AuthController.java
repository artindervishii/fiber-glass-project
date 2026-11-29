package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ChangePasswordRequest;
import com.fiberglassaa.auth.api.LoginRequest;
import com.fiberglassaa.auth.api.LogoutRequest;
import com.fiberglassaa.auth.api.RefreshRequest;
import com.fiberglassaa.auth.api.TokenResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.error.ApiException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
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

    @PostMapping("/login")
    @SecurityRequirements
    @Operation(summary = "Log in with employee number or email",
            description = "Errors: AUTH_INVALID_CREDENTIALS, AUTH_ACCOUNT_LOCKED, AUTH_ACCOUNT_DISABLED, RATE_LIMITED.")
    public TokenResponse login(@Valid @RequestBody LoginRequest request) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/refresh")
    @SecurityRequirements
    @Operation(summary = "Exchange a refresh token for new tokens",
            description = "Rotates the refresh token. Reusing an old one revokes the device's token family (AUTH_REFRESH_INVALID).")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest request) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/logout")
    @SecurityRequirements
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Revoke a refresh token", description = "Always 204, also for unknown tokens.")
    public void logout(@Valid @RequestBody LogoutRequest request) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Change the own password",
            description = "Revokes all other refresh tokens of the user. Call /auth/refresh afterwards for a fresh access token.")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        throw ApiException.notImplemented();
    }
}
