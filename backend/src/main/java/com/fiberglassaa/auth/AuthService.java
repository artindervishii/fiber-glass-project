package com.fiberglassaa.auth;

import com.fiberglassaa.auth.AccessTokenIssuer.IssuedAccessToken;
import com.fiberglassaa.auth.RefreshTokenService.IssuedRefreshToken;
import com.fiberglassaa.auth.api.AuthUser;
import com.fiberglassaa.auth.api.ChangePasswordRequest;
import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.auth.api.LoginRequest;
import com.fiberglassaa.auth.api.RefreshRequest;
import com.fiberglassaa.auth.api.TokenResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.JwtClaims;
import com.fiberglassaa.identity.LoginAccount;
import com.fiberglassaa.identity.UserAccountService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Login, refresh-token rotation, logout and password change.
 * Failure paths commit (noRollbackFor) so counters and revocations survive the error response.
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserAccountService accounts;
    private final RefreshTokenService refreshTokens;
    private final RefreshTokenRepository tokenRepository;
    private final AccessTokenIssuer accessTokens;
    private final LoginAttemptTracker attempts;
    private final RequestThrottle throttle;
    private final PasswordEncoder passwordEncoder;
    private final CurrentUserProvider currentUser;
    private final AuthProperties properties;
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final String dummyHash;

    public AuthService(UserAccountService accounts, RefreshTokenService refreshTokens,
                       RefreshTokenRepository tokenRepository, AccessTokenIssuer accessTokens,
                       LoginAttemptTracker attempts, RequestThrottle throttle, PasswordEncoder passwordEncoder,
                       CurrentUserProvider currentUser, AuthProperties properties, Clock clock,
                       ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.refreshTokens = refreshTokens;
        this.tokenRepository = tokenRepository;
        this.accessTokens = accessTokens;
        this.attempts = attempts;
        this.throttle = throttle;
        this.passwordEncoder = passwordEncoder;
        this.currentUser = currentUser;
        this.properties = properties;
        this.clock = clock;
        this.events = events;
        // Unknown logins are checked against this hash so they take as long as known ones.
        this.dummyHash = passwordEncoder.encode("timing-equaliser-" + UUID.randomUUID());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public TokenResponse login(LoginRequest request, String clientKey) {
        Instant now = clock.instant();
        OptionalLong wait = throttle.tryAcquire(clientKey, now);
        if (wait.isPresent()) {
            throw ApiException.retryAfter(ErrorCode.RATE_LIMITED, wait.getAsLong());
        }
        String login = UserAccountService.normaliseLogin(request.login());
        Optional<Instant> lock = attempts.lockedUntil(login, now);
        if (lock.isPresent()) {
            throw locked(lock.get(), now);
        }
        Optional<LoginAccount> account = accounts.findByLogin(login);
        if (account.isPresent() && account.get().lockedAt(now)) {
            throw locked(account.get().lockedUntil(), now);
        }
        boolean passwordMatches = passwordEncoder.matches(request.password(),
                account.map(LoginAccount::passwordHash).orElse(dummyHash));
        if (account.isEmpty() || !passwordMatches) {
            LoginAttemptTracker.Failure failure = attempts.recordFailure(login, now);
            account.ifPresent(found -> accounts.recordFailedLogin(found.userId(), failure.failures(),
                    failure.lockedUntil()));
            if (failure.locked()) {
                throw locked(failure.lockedUntil(), now);
            }
            Integer remaining = failure.remainingAttempts() <= properties.remainingAttemptsShownAt()
                    ? failure.remainingAttempts() : null;
            throw ApiException.invalidCredentials(remaining);
        }
        LoginAccount found = account.get();
        if (!found.enabled()) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_DISABLED);
        }
        attempts.reset(login);
        accounts.recordSuccessfulLogin(found.userId());
        // A new login on a device replaces that device's earlier sessions.
        refreshTokens.revokeDevice(found.userId(), request.deviceId(), RevocationReason.LOGOUT);
        ClientType clientType = request.effectiveClientType();
        log.info("Login succeeded for user {} ({})", found.userId(), clientType);
        return issue(found, UUID.randomUUID(), request.deviceId(), request.deviceName(), clientType, now).response();
    }

    @Transactional(noRollbackFor = ApiException.class)
    public TokenResponse refresh(RefreshRequest request) {
        Instant now = clock.instant();
        RefreshToken token = tokenRepository.findByHashForUpdate(TokenHashing.sha256(request.refreshToken()))
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_REFRESH_INVALID));
        if (!token.getDeviceId().equals(request.deviceId())) {
            log.warn("Refresh token of family {} presented by another device; revoking the family", token.getFamilyId());
            refreshTokens.revokeFamily(token.getFamilyId(), RevocationReason.REUSE_DETECTED);
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        RefreshToken current = token;
        if (token.getRevokedAt() != null) {
            current = retriedRotationOrRevoke(token, now);
        }
        if (!current.getExpiresAt().isAfter(now)) {
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        LoginAccount account = accounts.getAccount(current.getUserId());
        if (!account.enabled()) {
            refreshTokens.revokeFamily(current.getFamilyId(), RevocationReason.ACCOUNT_DISABLED);
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_DISABLED);
        }
        Issued issued = issue(account, current.getFamilyId(), current.getDeviceId(), current.getDeviceName(),
                current.getClientType(), now);
        current.rotateTo(issued.refreshTokenId(), now);
        return issued.response();
    }

    /**
     * A revoked token was presented. Within the grace period after its rotation, and only if its successor
     * was never used, treat it as a retry after a lost response and continue from the successor.
     * Anything else is reuse: the whole family is revoked.
     */
    private RefreshToken retriedRotationOrRevoke(RefreshToken token, Instant now) {
        boolean recentlyRotated = token.getRevokedReason() == RevocationReason.ROTATED
                && token.getReplacedById() != null
                && !token.getRevokedAt().plus(properties.refreshReuseGrace()).isBefore(now);
        if (recentlyRotated) {
            Optional<RefreshToken> successor = tokenRepository.findByIdForUpdate(token.getReplacedById());
            if (successor.isPresent() && successor.get().isActive(now)) {
                return successor.get();
            }
        }
        if (token.getRevokedReason() == RevocationReason.ROTATED) {
            log.warn("Reuse of rotated refresh token in family {}; revoking the family", token.getFamilyId());
            refreshTokens.revokeFamily(token.getFamilyId(), RevocationReason.REUSE_DETECTED);
        }
        throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
    }

    @Transactional
    public void logout(String refreshToken) {
        tokenRepository.findByTokenHash(TokenHashing.sha256(refreshToken)).ifPresent(token -> {
            refreshTokens.revokeFamily(token.getFamilyId(), RevocationReason.LOGOUT);
            events.publishEvent(new DeviceSignedOut(token.getUserId(), token.getDeviceId()));
        });
    }

    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        CurrentUser user = currentUser.current();
        LoginAccount account = accounts.getAccount(user.userId());
        if (!account.enabled()) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_DISABLED);
        }
        if (!passwordEncoder.matches(request.currentPassword(), account.passwordHash())) {
            throw ApiException.invalidField("currentPassword", FieldErrorCode.INVALID);
        }
        if (request.newPassword().equals(request.currentPassword())) {
            throw ApiException.invalidField("newPassword", FieldErrorCode.NOT_ALLOWED);
        }
        accounts.changePassword(user.userId(), passwordEncoder.encode(request.newPassword()));
        refreshTokens.revokeAllOfUser(user.userId(), currentSessionFamily(), RevocationReason.PASSWORD_CHANGED);
        log.info("Password changed for user {}", user.userId());
    }

    private record Issued(TokenResponse response, UUID refreshTokenId) {
    }

    private Issued issue(LoginAccount account, UUID family, String deviceId, @Nullable String deviceName,
                         ClientType clientType, Instant now) {
        IssuedRefreshToken refresh = refreshTokens.issue(account.userId(), family, deviceId, deviceName, clientType,
                now);
        IssuedAccessToken access = accessTokens.issue(account, family, clientType, now);
        TokenResponse response = new TokenResponse(access.value(), access.expiresAt(), refresh.value(),
                refresh.expiresAt(), account.mustChangePassword(),
                new AuthUser(account.userId(), account.employeeId(), account.displayName(), account.language()));
        return new Issued(response, refresh.id());
    }

    private static @Nullable UUID currentSessionFamily() {
        if (SecurityContextHolder.getContext().getAuthentication() != null
                && SecurityContextHolder.getContext().getAuthentication().getCredentials() instanceof Jwt jwt) {
            String sid = jwt.getClaimAsString(JwtClaims.SESSION_ID);
            return sid == null ? null : UUID.fromString(sid);
        }
        return null;
    }

    private static ApiException locked(@Nullable Instant until, Instant now) {
        long seconds = until == null ? 60 : Math.max(1, Duration.between(now, until).toSeconds());
        return ApiException.retryAfter(ErrorCode.AUTH_ACCOUNT_LOCKED, seconds);
    }
}
