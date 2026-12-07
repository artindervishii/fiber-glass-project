package com.fiberglassaa.mail;

import java.util.List;

/** A rendered email: subject, plain text, HTML, and the images the HTML shows by {@code cid:}. */
public record MailContent(String subject, String text, String html, List<InlineImage> inlineImages) {

    public MailContent {
        inlineImages = List.copyOf(inlineImages);
    }

    /** An image sent inside the email (no remote loading, no tracking). */
    public record InlineImage(String contentId, byte[] content, String contentType) {

        @Override
        public String toString() {
            return "InlineImage[contentId=" + contentId + ", contentType=" + contentType + ", bytes=" + content.length + "]";
        }
    }

    @Override
    public String toString() {
        return "MailContent[subject=" + subject + "]";
    }
}
