package com.fiberglassaa.mail;

/** A rendered email: subject, plain text and a simple HTML alternative. */
public record MailContent(String subject, String text, String html) {

    @Override
    public String toString() {
        return "MailContent[subject=" + subject + "]";
    }
}
