package com.fiberglassaa.mail;

import java.time.Duration;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.mail.*}. The SMTP server itself is {@code spring.mail.*} ({@code MAIL_HOST}, {@code MAIL_PORT}, …).
 *
 * @param from           sender address ({@code MAIL_FROM})
 * @param webAdminUrl    public address of the admin dashboard, for links in emails ({@code APP_WEB_ADMIN_URL})
 * @param mobileAppUrl   where employees get the app (store or download page), shown in the welcome email when set
 *                       ({@code APP_MOBILE_APP_URL})
 * @param maxAttempts    tries per email when the mail server cannot be reached or refuses for the moment
 * @param retryBackoff   wait before the second try; doubles for each further try
 * @param pendingTimeout a link email still unsent after this long (e.g. lost in a restart) counts as failed
 */
@ConfigurationProperties("app.mail")
public record MailProperties(@Nullable String from, @Nullable String webAdminUrl, @Nullable String mobileAppUrl,
                             int maxAttempts, Duration retryBackoff, Duration pendingTimeout) {
}
