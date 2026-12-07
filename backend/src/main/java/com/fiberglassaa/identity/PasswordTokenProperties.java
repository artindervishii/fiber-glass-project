package com.fiberglassaa.identity;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.password-tokens.*}: emailed set-password links. How long an activation (invitation) link works is the
 * company setting {@code security.invitationValidityHours}.
 *
 * @param resetTtl              how long a password-reset link works
 * @param resetPath             dashboard page that takes a reset link ({@code #token=…} is appended)
 * @param invitationPath        dashboard page that takes an activation link
 * @param forgotPath            dashboard page to request a reset link ("this wasn't me" in confirmations)
 * @param maxResetsPerHour      reset emails per account per hour; further requests still answer 202 but send nothing
 * @param maxInvitationsPerHour activation links per account per hour, emailed or copied; more is RATE_LIMITED
 */
@ConfigurationProperties("app.password-tokens")
public record PasswordTokenProperties(Duration resetTtl, String resetPath, String invitationPath, String forgotPath,
                                      int maxResetsPerHour, int maxInvitationsPerHour) {
}
