package com.fiberglassaa.identity;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.password-tokens.*}: emailed set-password links.
 *
 * @param resetTtl              how long a password-reset link works
 * @param invitationTtl         how long an invitation link works
 * @param resetPath             dashboard page that takes a reset link ({@code #token=…} is appended)
 * @param invitationPath        dashboard page that takes an invitation link
 * @param maxResetsPerHour      reset emails per account per hour; further requests still answer 202 but send nothing
 */
@ConfigurationProperties("app.password-tokens")
public record PasswordTokenProperties(Duration resetTtl, Duration invitationTtl, String resetPath,
                                      String invitationPath, int maxResetsPerHour) {
}
