package com.fiberglassaa.auth;

import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.security.AppSecurityProperties;
import com.fiberglassaa.identity.UserAccountService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Issues, revokes and cleans up refresh tokens. */
@Service
public class RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
    private static final Duration KEEP_EXPIRED = Duration.ofDays(30);

    record IssuedRefreshToken(UUID id, String value, Instant expiresAt) {
    }

    private final RefreshTokenRepository tokens;
    private final AppSecurityProperties securityProperties;
    private final LoginAttemptTracker attempts;
    private final UserAccountService accounts;
    private final Clock clock;

    public RefreshTokenService(RefreshTokenRepository tokens, AppSecurityProperties securityProperties,
                               LoginAttemptTracker attempts, UserAccountService accounts, Clock clock) {
        this.tokens = tokens;
        this.securityProperties = securityProperties;
        this.attempts = attempts;
        this.accounts = accounts;
        this.clock = clock;
    }

    IssuedRefreshToken issue(UUID userId, UUID familyId, String deviceId, @Nullable String deviceName, Instant now) {
        String value = TokenHashing.newToken();
        Instant expiresAt = now.plus(securityProperties.jwt().refreshTokenTtl());
        RefreshToken token = tokens.save(new RefreshToken(userId, TokenHashing.sha256(value), familyId, deviceId,
                deviceName, now, expiresAt));
        return new IssuedRefreshToken(token.getId(), value, expiresAt);
    }

    void revokeFamily(UUID familyId, RevocationReason reason) {
        tokens.revokeFamily(familyId, reason, clock.instant());
    }

    void revokeDevice(UUID userId, String deviceId, RevocationReason reason) {
        tokens.revokeDevice(userId, deviceId, reason, clock.instant());
    }

    void revokeAllOfUser(UUID userId, @Nullable UUID keepFamily, RevocationReason reason) {
        tokens.revokeAllOfUser(userId, keepFamily, reason, clock.instant());
    }

    /** Admin reset or deactivation: end every session in the admin's transaction. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onUserSessionsRevoked(UserSessionsRevoked event) {
        RevocationReason reason = event.reason() == SessionRevocationReason.PASSWORD_RESET
                ? RevocationReason.PASSWORD_RESET
                : RevocationReason.ACCOUNT_DISABLED;
        tokens.revokeAllOfUser(event.userId(), null, reason, clock.instant());
        if (event.reason() == SessionRevocationReason.PASSWORD_RESET) {
            accounts.loginKeys(event.userId()).forEach(attempts::reset);
        }
    }

    /** Deletes tokens that expired more than 30 days ago. */
    @Scheduled(cron = "${app.auth.token-cleanup-cron:0 30 3 * * *}")
    @Transactional
    public void deleteExpiredTokens() {
        int deleted = tokens.deleteExpiredBefore(clock.instant().minus(KEEP_EXPIRED));
        if (deleted > 0) {
            log.info("Deleted {} expired refresh tokens", deleted);
        }
    }
}
