package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

public record TokenResponse(
        @Schema(description = "JWT (HS256, 15 min). Send as `Authorization: Bearer <token>`.") String accessToken,
        @Schema(example = "2026-11-29T07:27:00Z") Instant accessTokenExpiresAt,
        @Schema(description = "Opaque, single-use, 30 days. Store in secure storage.") String refreshToken,
        @Schema(example = "2026-12-29T07:12:00Z") Instant refreshTokenExpiresAt,
        @Schema(description = "True after an admin reset: every other endpoint answers AUTH_PASSWORD_CHANGE_REQUIRED until POST /auth/password succeeds.")
        boolean mustChangePassword,
        AuthUser user,
        @Schema(description = "Dashboard (WEB) sign-ins only: the company requires two-step sign-in for this account "
                + "and it is not set up yet. Until POST /auth/mfa/setup/confirm succeeds every endpoint outside "
                + "/auth answers 403 AUTH_MFA_SETUP_REQUIRED; refresh afterwards for a token without the restriction. "
                + "Always false for the app.")
        boolean mfaSetupRequired) {
}
