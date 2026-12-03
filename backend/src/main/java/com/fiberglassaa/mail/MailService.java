package com.fiberglassaa.mail;

import com.fiberglassaa.common.events.MailDeliveryReported;
import jakarta.annotation.PreDestroy;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;

/**
 * Sends email through the SMTP server from {@code spring.mail.*}, one at a time on a background thread, after the
 * caller's transaction commits. Without a mail server, sender address or dashboard address nothing is sent; that is
 * logged once at startup. Addresses and contents are never logged.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final @Nullable JavaMailSender sender;
    private final MailProperties properties;
    private final ApplicationEventPublisher events;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(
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
                    executor.execute(() -> deliver(mail));
                }
            });
        } else {
            executor.execute(() -> deliver(mail));
        }
    }

    private void deliver(OutgoingMail mail) {
        MailDeliveryReported.Status status;
        try {
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(properties.from().strip());
            helper.setTo(mail.to());
            helper.setSubject(mail.content().subject());
            helper.setText(mail.content().text(), mail.content().html());
            sender.send(message);
            status = MailDeliveryReported.Status.SENT;
            log.info("Sent {} email {}", mail.kind(), mail.reference());
        } catch (MailException | MessagingException ex) {
            // The exception text can contain the address: log only its type.
            status = MailDeliveryReported.Status.FAILED;
            log.warn("Could not send {} email {}: {}", mail.kind(), mail.reference(), ex.getClass().getSimpleName());
        }
        try {
            events.publishEvent(new MailDeliveryReported(mail.reference(), status));
        } catch (RuntimeException ex) {
            log.error("Could not record the delivery of {} email {}", mail.kind(), mail.reference(), ex);
        }
    }

    @PreDestroy
    void shutdown() throws InterruptedException {
        executor.shutdown();
        if (!executor.awaitTermination(10, TimeUnit.SECONDS)) {
            log.warn("Emails still queued at shutdown were not sent");
            executor.shutdownNow();
        }
    }
}
