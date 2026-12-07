package com.fiberglassaa.auth;

import com.fiberglassaa.auth.AccessTokenIssuer.IssuedAccessToken;
import com.fiberglassaa.auth.RefreshTokenService.IssuedRefreshToken;
import com.fiberglassaa.auth.api.AuthUser;
import com.fiberglassaa.auth.api.ChangePasswordRequest;
import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.auth.api.ForgotPasswordRequest;
import com.fiberglassaa.auth.api.LoginRequest;
import com.fiberglassaa.auth.api.MfaVerifyRequest;
import com.fiberglassaa.auth.api.PasswordPolicyResponse;
import com.fiberglassaa.auth.api.PasswordTokenRequest;
import com.fiberglassaa.auth.api.RefreshRequest;
import com.fiberglassaa.auth.api.ResetPasswordRequest;
import com.fiberglassaa.auth.api.TokenResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.JwtClaims;
import com.fiberglassaa.identity.LoginAccount;
import com.fiberglassaa.identity.MfaProperties;
import com.fiberglassaa.identity.MfaService;
import com.fiberglassaa.identity.PasswordRules;
import com.fiberglassaa.identity.PasswordTokenService;
import com.fiberglassaa.identity.api.PasswordTokenInfoResponse;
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
 * Login (with the second step of a dashboard sign-in), refresh-token rotation, logout and password change.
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
    /** The emailed-link endpoints have a per-client budget of their own, apart from logins. */
    private final RequestThrottle passwordLinkThrottle;
    private final PasswordEncoder passwordEncoder;
    private final CurrentUserProvider currentUser;
    private final AuthProperties properties;
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final MfaService mfa;
    private final MfaChallengeRepository challenges;
    private final MfaProperties mfaProperties;
    /** Wrong second-step codes per account: at the limit the account is locked like after wrong passwords. */
    private final LoginAttemptTracker mfaAttempts;
    private final PasswordTokenService passwordTokens;
    private final String dummyHash;

    public AuthService(UserAccountService accounts, RefreshTokenService refreshTokens,
                       RefreshTokenRepository tokenRepository, AccessTokenIssuer accessTokens,
                       LoginAttemptTracker attempts, RequestThrottle throttle, PasswordEncoder passwordEncoder,
                       CurrentUserProvider currentUser, AuthProperties properties, Clock clock,
                       ApplicationEventPublisher events, MfaService mfa, MfaChallengeRepository challenges,
                       MfaProperties mfaProperties, PasswordTokenService passwordTokens) {
        this.accounts = accounts;
        this.refreshTokens = refreshTokens;
        this.tokenRepository = tokenRepository;
        this.accessTokens = accessTokens;
        this.attempts = attempts;
        this.throttle = throttle;
        this.passwordLinkThrottle = new RequestThrottle(properties.passwordLinkRequestsPerMinute());
        this.passwordEncoder = passwordEncoder;
        this.currentUser = currentUser;
        this.properties = properties;
        this.clock = clock;
        this.events = events;
        this.mfa = mfa;
        this.challenges = challenges;
        this.mfaProperties = mfaProperties;
        this.passwordTokens = passwordTokens;
        this.mfaAttempts = new LoginAttemptTracker(mfaProperties.maxAttempts(), properties.failureWindow(),
                properties.lockDuration());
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
        if (found.temporaryPasswordExpired(now)) {
            // Told only after the right password, so it reveals nothing about the account to anyone else.
            log.info("Expired temporary password presented for user {}", found.userId());
            throw new ApiException(ErrorCode.AUTH_TEMPORARY_PASSWORD_EXPIRED);
        }
        ClientType clientType = request.effectiveClientType();
        if (clientType == ClientType.WEB && mfa.isEnabled(found.userId())) {
            throw challenge(found, request, now);
        }
        accounts.recordSuccessfulLogin(found.userId());
        // A new login on a device replaces that device's earlier sessions.
        refreshTokens.revokeDevice(found.userId(), request.deviceId(), RevocationReason.LOGOUT);
        log.info("Login succeeded for user {} ({})", found.userId(), clientType);
        return issue(found, UUID.randomUUID(), request.deviceId(), request.deviceName(), clientType, now, now)
                .response();
    }

    /** The password was right; the dashboard sign-in continues with a code (POST /auth/mfa/verify). */
    private ApiException challenge(LoginAccount account, LoginRequest request, Instant now) {
        Optional<Instant> lock = mfaAttempts.lockedUntil(mfaKey(account.userId()), now);
        if (lock.isPresent()) {
            return locked(lock.get(), now);
        }
        String token = TokenHashing.newToken();
        Instant expiresAt = now.plus(mfaProperties.challengeTtl());
        challenges.save(new MfaChallenge(TokenHashing.sha256(token), account.userId(), request.deviceId(),
                request.deviceName(), ClientType.WEB, now, expiresAt));
        log.info("Password accepted for user {}; second sign-in step pending", account.userId());
        return ApiException.mfaRequired(token, expiresAt);
    }

    /**
     * The second step of a dashboard sign-in: an authenticator code or a recovery code. Wrong codes count per
     * sign-in (then it has to start again) and per account (then the account is locked for a while).
     */
    @Transactional(noRollbackFor = ApiException.class)
    public TokenResponse verifyMfa(MfaVerifyRequest request, String clientKey) {
        Instant now = clock.instant();
        OptionalLong wait = throttle.tryAcquire(clientKey, now);
        if (wait.isPresent()) {
            throw ApiException.retryAfter(ErrorCode.RATE_LIMITED, wait.getAsLong());
        }
        boolean withCode = request.code() != null && !request.code().isBlank();
        boolean withRecoveryCode = request.recoveryCode() != null && !request.recoveryCode().isBlank();
        if (withCode == withRecoveryCode) {
            throw ApiException.invalidField("code", withCode ? FieldErrorCode.NOT_ALLOWED : FieldErrorCode.REQUIRED);
        }
        int maxAttempts = mfaProperties.maxAttempts();
        MfaChallenge challenge = challenges.findByHashForUpdate(TokenHashing.sha256(request.challengeToken()))
                .filter(found -> found.usable(now, maxAttempts))
                .orElseThrow(() -> ApiException.mfaInvalid(0));
        UUID userId = challenge.getUserId();
        Optional<Instant> lock = mfaAttempts.lockedUntil(mfaKey(userId), now);
        if (lock.isPresent()) {
            throw locked(lock.get(), now);
        }
        LoginAccount account = accounts.getAccount(userId);
        if (!account.enabled()) {
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_DISABLED);
        }
        if (account.lockedAt(now)) {
            throw locked(account.lockedUntil(), now);
        }
        if (account.temporaryPasswordExpired(now)) {
            throw new ApiException(ErrorCode.AUTH_TEMPORARY_PASSWORD_EXPIRED);
        }
        boolean accepted = withCode
                ? mfa.verifyLoginCode(userId, request.code())
                : mfa.useRecoveryCode(userId, request.recoveryCode());
        if (!accepted) {
            int leftOnChallenge = challenge.recordFailure(maxAttempts);
            LoginAttemptTracker.Failure failure = mfaAttempts.recordFailure(mfaKey(userId), now);
            if (failure.locked()) {
                accounts.recordFailedLogin(userId, failure.failures(), failure.lockedUntil());
                log.warn("Too many wrong second-step codes for user {}; account locked", userId);
                throw locked(failure.lockedUntil(), now);
            }
            int remaining = Math.min(leftOnChallenge, failure.remainingAttempts());
            throw ApiException.mfaInvalid(remaining == 0 || remaining <= properties.remainingAttemptsShownAt()
                    ? remaining : null);
        }
        challenge.complete(now);
        mfaAttempts.reset(mfaKey(userId));
        accounts.recordSuccessfulLogin(userId);
        refreshTokens.revokeDevice(userId, challenge.getDeviceId(), RevocationReason.LOGOUT);
        log.info("Login succeeded for user {} ({}, two-step)", userId, challenge.getClientType());
        return issue(account, UUID.randomUUID(), challenge.getDeviceId(), challenge.getDeviceName(),
                challenge.getClientType(), now, now).response();
    }

    private static String mfaKey(UUID userId) {
        return "mfa:" + userId;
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
        RefreshToken predecessor = null;
        if (token.getRevokedAt() != null) {
            current = unusedSuccessorOrRevoke(token, now);
            predecessor = token;
        }
        if (!current.getExpiresAt().isAfter(now) || refreshTokens.idle(current, now)) {
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        LoginAccount account = accounts.getAccount(current.getUserId());
        if (!account.enabled()) {
            refreshTokens.revokeFamily(current.getFamilyId(), RevocationReason.ACCOUNT_DISABLED);
            throw new ApiException(ErrorCode.AUTH_ACCOUNT_DISABLED);
        }
        if (account.temporaryPasswordExpired(now)) {
            // A session that still has to replace its temporary password ends with it.
            log.info("Temporary password of user {} expired; ending session family {}", account.userId(),
                    current.getFamilyId());
            refreshTokens.revokeFamily(current.getFamilyId(), RevocationReason.PASSWORD_RESET);
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        Issued issued = issue(account, current.getFamilyId(), current.getDeviceId(), current.getDeviceName(),
                current.getClientType(), current.getSessionStartedAt(), now);
        current.rotateTo(issued.refreshTokenId(), now);
        if (predecessor != null) {
            // A further retry with the same old token then finds the pair issued now.
            predecessor.repointTo(issued.refreshTokenId());
        }
        return issued.response();
    }

    /**
     * A revoked token was presented (from its own device: checked before). If it was rotated within the
     * grace period and its successor was never used, the app lost the refresh response (connection dropped,
     * app killed before saving): continue from the successor. The session can never outlive the successor's
     * own expiry, so a short-lived client type gains nothing from the grace. A used successor, or a token past
     * the grace, is reuse and revokes the whole family.
     */
    private RefreshToken unusedSuccessorOrRevoke(RefreshToken token, Instant now) {
        if (token.getRevokedReason() != RevocationReason.ROTATED || token.getReplacedById() == null) {
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        if (token.getRevokedAt().plus(properties.refreshReuseGrace()).isBefore(now)) {
            throw reuse(token, "after the grace period");
        }
        RefreshToken successor = tokenRepository.findByIdForUpdate(token.getReplacedById())
                .orElseThrow(() -> new ApiException(ErrorCode.AUTH_REFRESH_INVALID));
        if (successor.getRevokedAt() != null) {
            if (successor.getRevokedReason() == RevocationReason.ROTATED) {
                throw reuse(token, "after its successor was used");
            }
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        if (!successor.getExpiresAt().isAfter(now)) {
            // The session simply ran out; nothing was reused.
            throw new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
        }
        return successor;
    }

    private ApiException reuse(RefreshToken token, String when) {
        log.warn("Rotated refresh token of family {} presented {}; revoking the family", token.getFamilyId(), when);
        refreshTokens.revokeFamily(token.getFamilyId(), RevocationReason.REUSE_DETECTED);
        return new ApiException(ErrorCode.AUTH_REFRESH_INVALID);
    }

    @Transactional
    public void logout(String refreshToken) {
        tokenRepository.findByTokenHash(TokenHashing.sha256(refreshToken)).ifPresent(token -> {
            refreshTokens.revokeFamily(token.getFamilyId(), RevocationReason.LOGOUT);
            events.publishEvent(new DeviceSignedOut(token.getUserId(), token.getDeviceId()));
        });
    }

    /** Emails a reset link when the login belongs to an active account with an email; answers alike in every case. */
    public void forgotPassword(ForgotPasswordRequest request, String clientKey) {
        throttlePasswordLinks(clientKey);
        passwordTokens.requestReset(UserAccountService.normaliseLogin(request.login()), request.language());
    }

    public PasswordTokenInfoResponse passwordTokenInfo(PasswordTokenRequest request, String clientKey) {
        throttlePasswordLinks(clientKey);
        return passwordTokens.tokenInfo(request.token());
    }

    /** Sets a password through an emailed link; every session of the account ends (in the same transaction). */
    public void resetPassword(ResetPasswordRequest request, String clientKey) {
        throttlePasswordLinks(clientKey);
        passwordTokens.setPassword(request.token(), request.newPassword());
    }

    /** What a new password must meet, for the forms that ask for one (public: it reveals nothing). */
    public PasswordPolicyResponse passwordPolicy() {
        return new PasswordPolicyResponse(accounts.passwordMinLength(), PasswordRules.MAX_LENGTH,
                passwordTokens.resetLinkValidity().toMinutes());
    }

    private void throttlePasswordLinks(String clientKey) {
        OptionalLong wait = passwordLinkThrottle.tryAcquire(clientKey, clock.instant());
        if (wait.isPresent()) {
            throw ApiException.retryAfter(ErrorCode.RATE_LIMITED, wait.getAsLong());
        }
    }

    /**
     * Changes the own password (also the forced change of a temporary one). Other sessions end; the account's email
     * address gets a confirmation.
     */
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
        if (account.temporaryPasswordExpired(clock.instant())) {
            throw new ApiException(ErrorCode.AUTH_TEMPORARY_PASSWORD_EXPIRED);
        }
        if (request.newPassword().equals(request.currentPassword())) {
            throw ApiException.invalidField("newPassword", FieldErrorCode.NOT_ALLOWED);
        }
        accounts.requireAllowedPassword("newPassword", request.newPassword(), user.userId());
        accounts.changeOwnPassword(user.userId(), passwordEncoder.encode(request.newPassword()));
        refreshTokens.revokeAllOfUser(user.userId(), currentSessionFamily(), RevocationReason.PASSWORD_CHANGED);
        log.info("Password changed for user {}", user.userId());
    }

    private record Issued(TokenResponse response, UUID refreshTokenId) {
    }

    private Issued issue(LoginAccount account, UUID family, String deviceId, @Nullable String deviceName,
                         ClientType clientType, Instant sessionStartedAt, Instant now) {
        IssuedRefreshToken refresh = refreshTokens.issue(account.userId(), family, deviceId, deviceName, clientType,
                sessionStartedAt, now);
        // Dashboard sessions of accounts the policy covers must set up two-step sign-in first; the app is exempt.
        boolean mfaSetupRequired = clientType == ClientType.WEB && mfa.isRequired(account.roles())
                && !mfa.isEnabled(account.userId());
        IssuedAccessToken access = accessTokens.issue(account, family, clientType, mfaSetupRequired, now);
        TokenResponse response = new TokenResponse(access.value(), access.expiresAt(), refresh.value(),
                refresh.expiresAt(), account.mustChangePassword(),
                new AuthUser(account.userId(), account.employeeId(), account.displayName(), account.language()),
                mfaSetupRequired);
        return new Issued(response, refresh.id());
    }

    /** The session (refresh-token family) of the request's access token, from its {@code sid} claim. */
    static @Nullable UUID currentSessionFamily() {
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
