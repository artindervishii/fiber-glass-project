package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.common.security.AppSecurityProperties;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Token lifetimes per client type: mobile from {@code app.security.jwt}, browsers from {@code app.auth.web}. */
@Component
class SessionLifetimes {

    private final AppSecurityProperties security;
    private final WebSessionProperties web;
    private final CompanySettingsService settings;

    SessionLifetimes(AppSecurityProperties security, WebSessionProperties web, CompanySettingsService settings) {
        this.security = security;
        this.web = web;
        this.settings = settings;
    }

    /**
     * A dashboard session is idle once its last refresh lies the company's window back. Its refresh token expires
     * then anyway; this also applies a window shortened since the token was issued. Mobile sessions never go idle.
     */
    boolean idle(ClientType clientType, Instant lastRefresh, Instant now) {
        return clientType == ClientType.WEB && !lastRefresh.plus(webWindow()).isAfter(now);
    }

    Duration accessToken(ClientType clientType) {
        return clientType == ClientType.WEB ? web.accessTokenTtl() : security.jwt().accessTokenTtl();
    }

    /** Dashboard refresh tokens last the company's inactivity window: every refresh slides it. */
    Duration refreshToken(ClientType clientType) {
        return clientType == ClientType.WEB ? webWindow() : security.jwt().refreshTokenTtl();
    }

    private Duration webWindow() {
        return Duration.ofMinutes(settings.securityPolicy().webIdleTimeoutMinutes());
    }
}
