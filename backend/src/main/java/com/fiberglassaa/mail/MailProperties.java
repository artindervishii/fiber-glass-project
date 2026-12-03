package com.fiberglassaa.mail;

import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.mail.*}. The SMTP server itself is {@code spring.mail.*} ({@code MAIL_HOST}, {@code MAIL_PORT}, …).
 *
 * @param from        sender address ({@code MAIL_FROM})
 * @param webAdminUrl public address of the admin dashboard, for links in emails ({@code APP_WEB_ADMIN_URL})
 */
@ConfigurationProperties("app.mail")
public record MailProperties(@Nullable String from, @Nullable String webAdminUrl) {
}
