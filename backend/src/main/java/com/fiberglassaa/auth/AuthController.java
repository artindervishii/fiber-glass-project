package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ChangePasswordRequest;
import com.fiberglassaa.auth.api.ForgotPasswordRequest;
import com.fiberglassaa.auth.api.LoginRequest;
import com.fiberglassaa.auth.api.LogoutRequest;
import com.fiberglassaa.auth.api.MfaVerifyRequest;
import com.fiberglassaa.auth.api.PasswordPolicyResponse;
import com.fiberglassaa.auth.api.PasswordTokenRequest;
import com.fiberglassaa.auth.api.RefreshRequest;
import com.fiberglassaa.auth.api.ResetPasswordRequest;
import com.fiberglassaa.auth.api.TokenResponse;
import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.identity.api.PasswordTokenInfoResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/auth")
@Tag(name = "Auth", description = "Login, two-step sign-in, token refresh, logout, password change and reset.")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/login")
    @SecurityRequirements
    @Operation(summary = "Log in with employee number or email",
            description = "Errors: AUTH_INVALID_CREDENTIALS (with remainingAttempts when 3 or fewer remain), "
                    + "AUTH_ACCOUNT_LOCKED (Retry-After), AUTH_ACCOUNT_DISABLED, RATE_LIMITED (Retry-After), "
                    + "403 AUTH_TEMPORARY_PASSWORD_EXPIRED (the right temporary password, but it ran out: the "
                    + "employee asks the administrator for a new one). mustChangePassword true: only POST "
                    + "/auth/password, /auth/refresh and /auth/logout work until the password is changed. "
                    + "clientType WEB with two-step sign-in on: 403 AUTH_MFA_REQUIRED with mfaChallengeToken and "
                    + "mfaChallengeExpiresAt; continue with POST /auth/mfa/verify. The app (MOBILE) never gets it.")
    public TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return auth.login(request, http.getRemoteAddr());
    }

    @PostMapping("/mfa/verify")
    @SecurityRequirements
    @Operation(summary = "Finish a dashboard sign-in with the second step",
            description = "Takes the challenge token from AUTH_MFA_REQUIRED and an authenticator code or a recovery "
                    + "code; returns the tokens of the login. Errors: AUTH_MFA_INVALID (remainingAttempts when 3 or "
                    + "fewer remain; 0 means the sign-in has to start again with POST /auth/login), "
                    + "AUTH_ACCOUNT_LOCKED (Retry-After), AUTH_ACCOUNT_DISABLED, AUTH_TEMPORARY_PASSWORD_EXPIRED, "
                    + "VALIDATION_FAILED.")
    public TokenResponse verifyMfa(@Valid @RequestBody MfaVerifyRequest request, HttpServletRequest http) {
        return auth.verifyMfa(request, http.getRemoteAddr());
    }

    @PostMapping("/password/forgot")
    @SecurityRequirements
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Email a password-reset link",
            description = "Always 202, whether or not the login exists or has an email, so nothing is revealed. The "
                    + "link opens the dashboard's reset page and works once, for resetLinkValidMinutes (GET "
                    + "/auth/password/policy). RATE_LIMITED (Retry-After) when one client asks too often; an account "
                    + "gets at most a few links an hour, silently.")
    public void forgotPassword(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        auth.forgotPassword(request, http.getRemoteAddr());
    }

    @GetMapping("/password/policy")
    @SecurityRequirements
    @Operation(summary = "What a new password must meet",
            description = "For every form that sets a password. Besides the length, a password must not be easy to "
                    + "guess (common passwords, one repeated character, keyboard runs, or the person's own name, "
                    + "employee number or email): VALIDATION_FAILED with fieldErrors code INVALID.")
    public PasswordPolicyResponse getPasswordPolicy() {
        return auth.passwordPolicy();
    }

    @PostMapping("/password/token-info")
    @SecurityRequirements
    @Operation(summary = "Check a set-password link before showing the form",
            description = "AUTH_RESET_TOKEN_INVALID when the link is unknown, expired, revoked or used.")
    public PasswordTokenInfoResponse getPasswordTokenInfo(@Valid @RequestBody PasswordTokenRequest request,
                                                          HttpServletRequest http) {
        return auth.passwordTokenInfo(request, http.getRemoteAddr());
    }

    @PostMapping("/password/reset")
    @SecurityRequirements
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Set a new password with an emailed link",
            description = "For password-reset and activation (invitation) links alike. Ends every session of the "
                    + "account, spends its other links and lifts a temporary lock; sign in afterwards. After a reset, "
                    + "the account's email address gets a confirmation. Errors: AUTH_RESET_TOKEN_INVALID, "
                    + "VALIDATION_FAILED with fieldErrors[newPassword] TOO_SHORT, TOO_LONG or INVALID (see GET "
                    + "/auth/password/policy).")
    public void resetPassword(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        auth.resetPassword(request, http.getRemoteAddr());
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
            description = "Wrong current password: VALIDATION_FAILED with fieldErrors[currentPassword]. A new "
                    + "password that breaks the rules: fieldErrors[newPassword] TOO_SHORT, TOO_LONG, INVALID (easy "
                    + "to guess) or NOT_ALLOWED (same as the current one). An expired temporary password: 403 "
                    + "AUTH_TEMPORARY_PASSWORD_EXPIRED. Revokes the user's other sessions and emails a confirmation. "
                    + "Call /auth/refresh afterwards for an access token without the forced change.")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        auth.changePassword(request);
    }
}
