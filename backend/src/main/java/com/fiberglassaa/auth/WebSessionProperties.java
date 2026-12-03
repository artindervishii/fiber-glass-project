package com.fiberglassaa.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.auth.web.*}: the access-token lifetime of browser sessions (login with {@code clientType = WEB}).
 * Their refresh tokens last the company's inactivity window ({@code security.webIdleTimeoutMinutes}). Mobile
 * sessions keep {@code app.security.jwt.*}.
 */
@ConfigurationProperties("app.auth.web")
public record WebSessionProperties(Duration accessTokenTtl) {

    public WebSessionProperties {
        if (accessTokenTtl == null || accessTokenTtl.isNegative() || accessTokenTtl.isZero()) {
            throw new IllegalArgumentException("app.auth.web needs a positive access-token-ttl");
        }
    }
}
