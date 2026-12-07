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
 * @param passwordLinkRequestsPerMinute "forgot password", link checks and setting a password with a link, per
 *                                client IP and minute before RATE_LIMITED (a budget of its own, apart from logins)
 * @param refreshReuseGrace       a rotated refresh token may be presented again, from the same device, within this
 *                                time after its rotation as long as its successor was never used (the app lost the
 *                                response or died before saving it); the session still ends with the successor's
 *                                expiry
 */
@ConfigurationProperties("app.auth")
public record AuthProperties(
        int maxFailedAttempts,
        Duration failureWindow,
        Duration lockDuration,
        int remainingAttemptsShownAt,
        int loginRequestsPerMinute,
        int passwordLinkRequestsPerMinute,
        Duration refreshReuseGrace) {
}
