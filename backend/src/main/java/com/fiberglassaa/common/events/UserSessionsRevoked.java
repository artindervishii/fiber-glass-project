package com.fiberglassaa.common.events;

import java.util.UUID;

/**
 * An administrator reset the password or disabled the account: every refresh token of the user must
 * be revoked in the same transaction. A password reset also lifts a temporary login lock. A two-step
 * sign-in reset ends only the dashboard sessions.
 */
public record UserSessionsRevoked(UUID userId, SessionRevocationReason reason) {
}
