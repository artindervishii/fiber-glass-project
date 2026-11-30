package com.fiberglassaa.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.auth.web.*}: token lifetimes of browser sessions (login with {@code clientType = WEB}). The
 * refresh lifetime is an idle timeout: every refresh issues a token valid for this long from then on.
 * Mobile sessions keep {@code app.security.jwt.*}.
 */
@ConfigurationProperties("app.auth.web")
public record WebSessionProperties(Duration accessTokenTtl, Duration refreshTokenTtl) {

    public WebSessionProperties {
        if (accessTokenTtl == null || accessTokenTtl.isNegative() || accessTokenTtl.isZero()
                || refreshTokenTtl == null || refreshTokenTtl.compareTo(accessTokenTtl) <= 0) {
            throw new IllegalArgumentException(
                    "app.auth.web needs a positive access-token-ttl and a longer refresh-token-ttl");
        }
    }
}
