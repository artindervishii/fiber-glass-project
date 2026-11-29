package com.fiberglassaa.common.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/** HS256 access tokens signed with {@code JWT_SECRET}. Startup fails when the secret is missing or short. */
@Configuration(proxyBeanMethods = false)
public class JwtConfig {

    /** OAuth2 error code set by the expiry validator; the entry point maps it to AUTH_TOKEN_EXPIRED. */
    public static final String TOKEN_EXPIRED_ERROR = "token_expired";
    static final int MIN_SECRET_BYTES = 32;
    private static final Duration CLOCK_SKEW = Duration.ofSeconds(30);

    @Bean
    SecretKey jwtSigningKey(AppSecurityProperties properties) {
        return signingKey(properties.jwt().secret());
    }

    static SecretKey signingKey(String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("JWT_SECRET is not set. Set at least 32 random bytes (see .env.example).");
        }
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET must be at least " + MIN_SECRET_BYTES + " bytes long.");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtSigningKey) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(jwtSigningKey));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtSigningKey, AppSecurityProperties properties, Clock clock) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtSigningKey)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new ExpiryValidator(clock),
                new JwtIssuerValidator(properties.jwt().issuer())));
        return decoder;
    }

    /** Checks exp/nbf against the injected clock and reports expiry with its own error code. */
    static final class ExpiryValidator implements OAuth2TokenValidator<Jwt> {

        private final Clock clock;

        ExpiryValidator(Clock clock) {
            this.clock = clock;
        }

        @Override
        public OAuth2TokenValidatorResult validate(Jwt token) {
            Instant now = clock.instant();
            Instant expiresAt = token.getExpiresAt();
            if (expiresAt == null) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Missing exp claim", null));
            }
            if (now.minus(CLOCK_SKEW).isAfter(expiresAt)) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error(TOKEN_EXPIRED_ERROR, "Token expired", null));
            }
            Instant notBefore = token.getNotBefore();
            if (notBefore != null && now.plus(CLOCK_SKEW).isBefore(notBefore)) {
                return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Token not yet valid", null));
            }
            return OAuth2TokenValidatorResult.success();
        }
    }
}
