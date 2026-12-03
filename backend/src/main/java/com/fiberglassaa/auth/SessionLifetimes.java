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
     * A dashboard session counts as idle when its last refresh lies further back than the company's idle timeout
     * plus one access-token lifetime. Any request after the access token expired would have refreshed it, so the
     * last request is then at least the idle timeout ago: nobody is signed out while working. Mobile sessions
     * never go idle.
     */
    boolean idle(ClientType clientType, Instant lastRefresh, Instant now) {
        if (clientType != ClientType.WEB) {
            return false;
        }
        Duration timeout = Duration.ofMinutes(settings.securityPolicy().webIdleTimeoutMinutes());
        return lastRefresh.plus(timeout).plus(web.accessTokenTtl()).isBefore(now);
    }

    Duration accessToken(ClientType clientType) {
        return clientType == ClientType.WEB ? web.accessTokenTtl() : security.jwt().accessTokenTtl();
    }

    Duration refreshToken(ClientType clientType) {
        return clientType == ClientType.WEB ? web.refreshTokenTtl() : security.jwt().refreshTokenTtl();
    }
}
