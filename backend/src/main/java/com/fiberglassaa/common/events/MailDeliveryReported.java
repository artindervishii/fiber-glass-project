package com.fiberglassaa.common.events;

import java.util.UUID;

/**
 * The outcome of sending one email, published by the mail module from its sending thread (outside any transaction).
 * {@code reference} is what the sender passed in, e.g. the ID of an invitation link.
 */
public record MailDeliveryReported(UUID reference, Status status) {

    public enum Status {
        /** The mail server accepted the email. */
        SENT,
        /** Sending failed, also after the automatic retries. */
        FAILED
    }
}
