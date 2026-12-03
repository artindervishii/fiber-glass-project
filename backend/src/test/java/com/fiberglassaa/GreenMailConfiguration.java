package com.fiberglassaa;

import com.icegreen.greenmail.util.GreenMail;
import com.icegreen.greenmail.util.ServerSetupTest;
import jakarta.mail.BodyPart;
import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/**
 * One in-process SMTP server (GreenMail) for the whole test JVM; the application's mail sender points at it.
 * Tests purge it before use and wait for messages, since sending happens on a background thread.
 */
@TestConfiguration(proxyBeanMethods = false)
public class GreenMailConfiguration {

    static final GreenMail GREEN_MAIL = start();

    private static GreenMail start() {
        GreenMail server = new GreenMail(ServerSetupTest.SMTP.dynamicPort());
        server.start();
        return server;
    }

    // destroyMethod "" keeps a cached context from stopping the server other contexts still use.
    @Bean(destroyMethod = "")
    GreenMail greenMail() {
        return GREEN_MAIL;
    }

    @Bean
    JavaMailSender javaMailSender() {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost("127.0.0.1");
        sender.setPort(GREEN_MAIL.getSmtp().getPort());
        sender.setDefaultEncoding("UTF-8");
        return sender;
    }

    /** The decoded part of the given type ("text/plain" or "text/html"), or null. */
    public static @Nullable String part(MimeMessage message, String mimeType) throws MessagingException, IOException {
        return find(message, mimeType);
    }

    private static @Nullable String find(Part part, String mimeType) throws MessagingException, IOException {
        if (part.isMimeType(mimeType)) {
            return (String) part.getContent();
        }
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart child = multipart.getBodyPart(i);
                String found = find(child, mimeType);
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }
}
