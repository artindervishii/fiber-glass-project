package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.common.security.AppSecurityProperties;
import java.time.Duration;
import org.springframework.stereotype.Component;

/** Token lifetimes per client type: mobile from {@code app.security.jwt}, browsers from {@code app.auth.web}. */
@Component
class SessionLifetimes {

    private final AppSecurityProperties security;
    private final WebSessionProperties web;

    SessionLifetimes(AppSecurityProperties security, WebSessionProperties web) {
        this.security = security;
        this.web = web;
    }

    Duration accessToken(ClientType clientType) {
        return clientType == ClientType.WEB ? web.accessTokenTtl() : security.jwt().accessTokenTtl();
    }

    Duration refreshToken(ClientType clientType) {
        return clientType == ClientType.WEB ? web.refreshTokenTtl() : security.jwt().refreshTokenTtl();
    }
}
