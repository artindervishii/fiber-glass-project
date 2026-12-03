package com.fiberglassaa.identity;

import java.time.Duration;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.mfa.*}: two-step sign-in.
 *
 * @param issuer            name shown in the authenticator app
 * @param encryptionKey     base64 key (at least 32 bytes) that encrypts authenticator secrets ({@code MFA_ENCRYPTION_KEY});
 *                          when empty, a key derived from the JWT secret is used
 * @param recoveryCodes     how many recovery codes a set holds
 * @param challengeTtl      how long the second step of a sign-in may take
 * @param maxAttempts       wrong codes per sign-in, and per account within {@code app.auth.failure-window}, before
 *                          the sign-in has to start again (and the account is locked for {@code app.auth.lock-duration})
 */
@ConfigurationProperties("app.mfa")
public record MfaProperties(String issuer, @Nullable String encryptionKey, int recoveryCodes, Duration challengeTtl,
                            int maxAttempts) {
}
