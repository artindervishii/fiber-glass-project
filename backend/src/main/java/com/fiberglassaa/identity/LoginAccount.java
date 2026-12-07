package com.fiberglassaa.identity;

import com.fiberglassaa.identity.api.AccountStatus;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** What the auth module needs to log a user in. Never log it: it holds the password hash. */
public record LoginAccount(
        UUID userId,
        String passwordHash,
        AccountStatus status,
        @Nullable Instant lockedUntil,
        boolean mustChangePassword,
        PasswordState passwordState,
        @Nullable Instant temporaryPasswordExpiresAt,
        @Nullable UUID employeeId,
        boolean employeeActive,
        String displayName,
        String language,
        Set<String> roles) {

    /** Active account and, for employees, an active employee record. */
    public boolean enabled() {
        return status == AccountStatus.ACTIVE && (employeeId == null || employeeActive);
    }

    /** A temporary password whose time is up: it no longer signs in, refreshes or changes anything. */
    public boolean temporaryPasswordExpired(Instant now) {
        return passwordState == PasswordState.TEMPORARY && temporaryPasswordExpiresAt != null
                && !temporaryPasswordExpiresAt.isAfter(now);
    }

    public boolean lockedAt(Instant now) {
        return lockedUntil != null && lockedUntil.isAfter(now);
    }

    @Override
    public String toString() {
        return "LoginAccount[userId=" + userId + ", status=" + status + "]";
    }
}
