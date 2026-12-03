package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.UserSessionsRevoked;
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
    private final MfaChallengeRepository challenges;
    private final SessionLifetimes lifetimes;
    private final LoginAttemptTracker attempts;
    private final UserAccountService accounts;
    private final Clock clock;

    public RefreshTokenService(RefreshTokenRepository tokens, MfaChallengeRepository challenges,
                               SessionLifetimes lifetimes, LoginAttemptTracker attempts, UserAccountService accounts,
                               Clock clock) {
        this.tokens = tokens;
        this.challenges = challenges;
        this.lifetimes = lifetimes;
        this.attempts = attempts;
        this.accounts = accounts;
        this.clock = clock;
    }

    IssuedRefreshToken issue(UUID userId, UUID familyId, String deviceId, @Nullable String deviceName,
                             ClientType clientType, Instant sessionStartedAt, Instant now) {
        String value = TokenHashing.newToken();
        Instant expiresAt = now.plus(lifetimes.refreshToken(clientType));
        RefreshToken token = tokens.save(new RefreshToken(userId, TokenHashing.sha256(value), familyId, deviceId,
                deviceName, clientType, sessionStartedAt, now, expiresAt));
        return new IssuedRefreshToken(token.getId(), value, expiresAt);
    }

    /** The session of this token has been unused for longer than its client type allows. */
    boolean idle(RefreshToken token, Instant now) {
        return lifetimes.idle(token.getClientType(), token.getIssuedAt(), now);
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

    /** Admin reset or deactivation: end every session (dashboard sessions only for an MFA reset) in the admin's transaction. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onUserSessionsRevoked(UserSessionsRevoked event) {
        if (event.reason() == SessionRevocationReason.MFA_RESET) {
            tokens.revokeAllOfUserAndClient(event.userId(), ClientType.WEB, RevocationReason.MFA_RESET, clock.instant());
            return;
        }
        RevocationReason reason = event.reason() == SessionRevocationReason.PASSWORD_RESET
                ? RevocationReason.PASSWORD_RESET
                : RevocationReason.ACCOUNT_DISABLED;
        tokens.revokeAllOfUser(event.userId(), null, reason, clock.instant());
        if (event.reason() == SessionRevocationReason.PASSWORD_RESET) {
            accounts.loginKeys(event.userId()).forEach(attempts::reset);
        }
    }

    /** Deletes tokens that expired more than 30 days ago, and second-step challenges older than a day. */
    @Scheduled(cron = "${app.auth.token-cleanup-cron:0 30 3 * * *}")
    @Transactional
    public void deleteExpiredTokens() {
        Instant now = clock.instant();
        int deleted = tokens.deleteExpiredBefore(now.minus(KEEP_EXPIRED));
        if (deleted > 0) {
            log.info("Deleted {} expired refresh tokens", deleted);
        }
        int challengesDeleted = challenges.deleteExpiredBefore(now.minus(Duration.ofDays(1)));
        if (challengesDeleted > 0) {
            log.info("Deleted {} expired sign-in challenges", challengesDeleted);
        }
    }
}
