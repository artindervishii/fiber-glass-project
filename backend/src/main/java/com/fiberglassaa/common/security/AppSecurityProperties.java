package com.fiberglassaa.common.security;

import java.time.Duration;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.security.*}. {@code publicApiDocs} opens Swagger UI and /v3/api-docs (dev and tests only).
 */
@ConfigurationProperties("app.security")
public record AppSecurityProperties(boolean publicApiDocs, Jwt jwt) {

    /** HS256 signing settings. The secret comes from {@code JWT_SECRET} and must be at least 32 bytes. */
    public record Jwt(@Nullable String secret, String issuer, Duration accessTokenTtl, Duration refreshTokenTtl) {
    }
}
