package com.fiberglassaa.mail;

import com.fiberglassaa.common.events.MailDeliveryReported;
import jakarta.annotation.PreDestroy;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailParseException;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;

/**
 * Sends email through the SMTP server from {@code spring.mail.*}, one at a time on a background thread, after the
 * caller's transaction commits (nothing leaves for a change that was rolled back). A mail server that cannot be
 * reached or refuses for the moment gets {@code app.mail.max-attempts} tries with a growing pause; the result
 * (sent, or failed after the last try) is published as {@link MailDeliveryReported}. Without a mail server, sender
 * address or dashboard address nothing is sent; that is logged once at startup. Addresses and contents are never
 * logged.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final @Nullable JavaMailSender sender;
    private final MailProperties properties;
    private final ApplicationEventPublisher events;
    private final ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor(
            Thread.ofVirtual().name("mail-sender").factory());

    public MailService(ObjectProvider<JavaMailSender> sender, MailProperties properties,
                       ApplicationEventPublisher events) {
        this.sender = sender.getIfAvailable();
        this.properties = properties;
        this.events = events;
        if (!configured()) {
            log.info("Mail is not configured (MAIL_HOST, MAIL_FROM or APP_WEB_ADMIN_URL is empty); no email will be sent");
        }
    }

    /** True when emails can actually leave: a mail server, a sender address and the dashboard address are set. */
    public boolean configured() {
        return sender != null && StringUtils.hasText(properties.from()) && StringUtils.hasText(properties.webAdminUrl());
    }

    /** A link into the admin dashboard; the token goes in the fragment so it never reaches a server log. */
    public String webAdminLink(String path, String token) {
        return webAdminLink(path) + "#token=" + token;
    }

    /** A plain link to a page of the admin dashboard (the page asks for sign-in as usual). */
    public String webAdminLink(String path) {
        String base = properties.webAdminUrl() == null ? "" : properties.webAdminUrl().strip();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + (path.startsWith("/") ? path : "/" + path);
    }

    /** Where employees get the app, when the company has set it ({@code APP_MOBILE_APP_URL}). */
    public @Nullable String mobileAppLink() {
        return StringUtils.hasText(properties.mobileAppUrl()) ? properties.mobileAppUrl().strip() : null;
    }

    /** How long a link email may stay unsent before it counts as failed. */
    public Duration pendingTimeout() {
        return properties.pendingTimeout();
    }

    /**
     * Sends after the current transaction commits (at once without one). Does nothing when mail is not configured;
     * check {@link #configured()} first to record that.
     */
    public void sendAfterCommit(OutgoingMail mail) {
        if (!configured()) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    schedule(mail, 1, Duration.ZERO);
                }
            });
        } else {
            schedule(mail, 1, Duration.ZERO);
        }
    }

    private void schedule(OutgoingMail mail, int attempt, Duration delay) {
        executor.schedule(() -> attempt(mail, attempt), delay.toMillis(), TimeUnit.MILLISECONDS);
    }

    private void attempt(OutgoingMail mail, int attempt) {
        try {
            sender.send(message(mail));
            log.info("Sent {} email {} (attempt {})", mail.kind(), mail.reference(), attempt);
            report(mail, MailDeliveryReported.Status.SENT);
        } catch (MailException | MessagingException ex) {
            // The exception text can contain the address: log only its type.
            boolean retry = transientFailure(ex) && attempt < Math.max(1, properties.maxAttempts());
            if (retry) {
                Duration wait = properties.retryBackoff().multipliedBy(1L << (attempt - 1));
                log.warn("Could not send {} email {} (attempt {}): {}; trying again in {} ms", mail.kind(),
                        mail.reference(), attempt, ex.getClass().getSimpleName(), wait.toMillis());
                schedule(mail, attempt + 1, wait);
            } else {
                log.warn("Could not send {} email {} (attempt {}, giving up): {}", mail.kind(), mail.reference(),
                        attempt, ex.getClass().getSimpleName());
                report(mail, MailDeliveryReported.Status.FAILED);
            }
        }
    }

    private MimeMessage message(OutgoingMail mail) throws MessagingException {
        MimeMessage message = sender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                "UTF-8");
        helper.setFrom(properties.from().strip());
        helper.setTo(mail.to());
        helper.setSubject(mail.content().subject());
        helper.setText(mail.content().text(), mail.content().html());
        List<MailContent.InlineImage> images = mail.content().inlineImages();
        for (MailContent.InlineImage image : images) {
            // Inline parts go after the text (MimeMessageHelper's rule).
            helper.addInline(image.contentId(), new ByteArrayResource(image.content()), image.contentType());
        }
        return message;
    }

    /** Connection problems and temporary refusals are worth another try; a bad message or login is not. */
    private static boolean transientFailure(Exception ex) {
        return !(ex instanceof MessagingException || ex instanceof MailAuthenticationException
                || ex instanceof MailParseException || ex instanceof MailPreparationException);
    }

    private void report(OutgoingMail mail, MailDeliveryReported.Status status) {
        try {
            events.publishEvent(new MailDeliveryReported(mail.reference(), status));
        } catch (RuntimeException ex) {
            log.error("Could not record the delivery of {} email {}", mail.kind(), mail.reference(), ex);
        }
    }

    /** Waits briefly for queued emails; retries still waiting are dropped (their links then show as failed). */
    @PreDestroy
    void shutdown() throws InterruptedException {
        executor.shutdown();
        if (!executor.awaitTermination(10, TimeUnit.SECONDS)) {
            int dropped = executor.shutdownNow().size();
            log.warn("{} emails still queued at shutdown were not sent", dropped);
        }
    }
}
