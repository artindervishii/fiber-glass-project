package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.SignInSessionResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.events.DeviceSignedOut;
import com.fiberglassaa.common.security.CurrentUserProvider;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The signed-in user's own sessions (one per refresh-token family): listed, and signed out one by one or all but
 * the current one. A signed-out session cannot refresh; its access token runs out within its short lifetime, and
 * a signed-out phone stops receiving pushes.
 */
@Service
class SignInSessionService {

    private static final Logger log = LoggerFactory.getLogger(SignInSessionService.class);

    private final RefreshTokenRepository tokens;
    private final RefreshTokenService refreshTokens;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    SignInSessionService(RefreshTokenRepository tokens, RefreshTokenService refreshTokens,
                         CurrentUserProvider currentUser, ApplicationEventPublisher events, Clock clock) {
        this.tokens = tokens;
        this.refreshTokens = refreshTokens;
        this.currentUser = currentUser;
        this.events = events;
        this.clock = clock;
    }

    /** Active sessions, the current one first, then the most recently active. */
    @Transactional(readOnly = true)
    List<SignInSessionResponse> listMine() {
        Instant now = clock.instant();
        @Nullable UUID current = AuthService.currentSessionFamily();
        return active(currentUser.current().userId(), now).stream()
                .map(token -> new SignInSessionResponse(token.getFamilyId(), token.getClientType(),
                        token.getDeviceName(), token.getSessionStartedAt(), token.getIssuedAt(),
                        token.getFamilyId().equals(current)))
                .sorted(Comparator.comparing(SignInSessionResponse::current).reversed()
                        .thenComparing(SignInSessionResponse::lastActiveAt, Comparator.reverseOrder()))
                .toList();
    }

    /** Signs one of the user's sessions out, the current one included; NOT_FOUND for another user's session. */
    @Transactional
    void signOut(UUID sessionId) {
        UUID userId = currentUser.current().userId();
        if (!tokens.existsByUserIdAndFamilyId(userId, sessionId)) {
            throw ApiException.notFound("No such session.");
        }
        List<RefreshToken> ended = active(userId, clock.instant()).stream()
                .filter(token -> token.getFamilyId().equals(sessionId)).toList();
        end(userId, ended);
    }

    /** Signs out every session of the user except the one making the request. */
    @Transactional
    void signOutOthers() {
        UUID userId = currentUser.current().userId();
        @Nullable UUID current = AuthService.currentSessionFamily();
        List<RefreshToken> ended = active(userId, clock.instant()).stream()
                .filter(token -> !token.getFamilyId().equals(current)).toList();
        end(userId, ended);
    }

    private List<RefreshToken> active(UUID userId, Instant now) {
        return tokens.findActiveOfUser(userId, now).stream()
                .filter(token -> !refreshTokens.idle(token, now)).toList();
    }

    private void end(UUID userId, List<RefreshToken> sessions) {
        List<String> devices = sessions.stream().map(RefreshToken::getDeviceId).distinct().toList();
        sessions.stream().map(RefreshToken::getFamilyId).distinct()
                .forEach(family -> refreshTokens.revokeFamily(family, RevocationReason.LOGOUT));
        devices.forEach(device -> events.publishEvent(new DeviceSignedOut(userId, device)));
        log.info("User {} signed out {} session(s)", userId, sessions.size());
    }
}
