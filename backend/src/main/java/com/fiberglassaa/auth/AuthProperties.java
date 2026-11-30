package com.fiberglassaa.auth;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.auth.*}: login lockout, throttling and refresh-token rules.
 *
 * @param maxFailedAttempts       failed logins (per normalised login) within {@code failureWindow} before a lock
 * @param lockDuration            how long the temporary lock lasts
 * @param remainingAttemptsShownAt {@code remainingAttempts} is returned when this many or fewer attempts remain
 * @param loginRequestsPerMinute  login requests per client IP and minute before RATE_LIMITED
 * @param refreshReuseGrace       a just-rotated refresh token may be presented again within this time (lost
 *                                response on a bad connection) as long as its successor was never used
 */
@ConfigurationProperties("app.auth")
public record AuthProperties(
        int maxFailedAttempts,
        Duration failureWindow,
        Duration lockDuration,
        int remainingAttemptsShownAt,
        int loginRequestsPerMinute,
        Duration refreshReuseGrace) {
}
