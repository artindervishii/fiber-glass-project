package com.fiberglassaa.mail;

import java.util.UUID;

/**
 * One email to send. {@code kind} names it in logs (never the address); {@code reference} comes back in
 * {@link com.fiberglassaa.common.events.MailDeliveryReported}.
 */
public record OutgoingMail(String to, MailContent content, String kind, UUID reference) {

    @Override
    public String toString() {
        return "OutgoingMail[kind=" + kind + ", reference=" + reference + "]";
    }
}
