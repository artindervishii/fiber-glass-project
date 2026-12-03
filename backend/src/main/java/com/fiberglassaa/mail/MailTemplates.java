package com.fiberglassaa.mail;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/**
 * The emails, in English, German and Albanian (texts in {@code mail/messages*.properties}). Plain and brand-light:
 * no images, no tracking. Subjects never carry personal data.
 */
@Component
public class MailTemplates {

    private static final Set<String> LANGUAGES = Set.of("en", "de", "sq");

    private final ResourceBundleMessageSource messages = new ResourceBundleMessageSource();

    public MailTemplates() {
        messages.setBasename("mail/messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
    }

    /** A password-reset link, valid for {@code validMinutes}. */
    public MailContent passwordReset(String language, String name, String company, String link, long validMinutes) {
        Locale locale = locale(language);
        return render(locale, "passwordReset", name, company, link, List.of(
                text(locale, "passwordReset.intro", company)), List.of(
                text(locale, "passwordReset.validity", validMinutes),
                text(locale, "passwordReset.ignore")));
    }

    /** An invitation to choose a password for a new account; the date is shown in the employee's time zone. */
    public MailContent invitation(String language, String name, String company, String login, String link,
                                  Instant validUntil, ZoneId zone) {
        Locale locale = locale(language);
        String until = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
                .withLocale(locale).withZone(zone).format(validUntil);
        return render(locale, "invitation", name, company, link, List.of(
                text(locale, "invitation.intro", company),
                text(locale, "invitation.login", login)), List.of(
                text(locale, "invitation.validity", until),
                text(locale, "invitation.ignore")));
    }

    /**
     * A scheduled export finished: ready in the export history (kept {@code keptDays}) or failed. Links to the
     * history, never to or with the file.
     */
    public MailContent scheduledExport(String language, String name, String company, String scheduleName,
                                       boolean ready, String link, long keptDays) {
        Locale locale = locale(language);
        String kind = ready ? "scheduledExportReady" : "scheduledExportFailed";
        return render(locale, kind, name, company, link, List.of(text(locale, kind + ".intro", scheduleName)),
                List.of(ready ? text(locale, kind + ".kept", keptDays) : text(locale, kind + ".next"),
                        text(locale, "scheduledExport.manage")));
    }

    private MailContent render(Locale locale, String kind, String name, String company, String link,
                               List<String> before, List<String> after) {
        String greeting = text(locale, "greeting", name);
        String action = text(locale, kind + ".action");
        String footer = text(locale, "footer", company);

        List<String> lines = new ArrayList<>();
        lines.add(greeting);
        lines.add("");
        before.forEach(line -> {
            lines.add(line);
            lines.add("");
        });
        lines.add(action + ":");
        lines.add(link);
        lines.add("");
        after.forEach(line -> {
            lines.add(line);
            lines.add("");
        });
        lines.add("--");
        lines.add(footer);
        String plain = String.join("\r\n", lines) + "\r\n";

        StringBuilder html = new StringBuilder(1024)
                .append("<!DOCTYPE html><html lang=\"").append(locale.getLanguage()).append("\"><head><meta charset=\"utf-8\">")
                .append("<meta name=\"viewport\" content=\"width=device-width\"><title>")
                .append(escape(text(locale, kind + ".subject"))).append("</title></head>")
                .append("<body style=\"margin:0;padding:24px;background:#f5f6f8;font-family:Arial,Helvetica,sans-serif;")
                .append("color:#1d2430;font-size:15px;line-height:1.5\">")
                .append("<div style=\"max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:24px\">")
                .append(paragraph(greeting));
        before.forEach(line -> html.append(paragraph(line)));
        html.append("<p style=\"margin:24px 0\"><a href=\"").append(escape(link))
                .append("\" style=\"display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;")
                .append("padding:12px 20px;border-radius:6px;font-weight:bold\">").append(escape(action)).append("</a></p>");
        after.forEach(line -> html.append(paragraph(line)));
        html.append("<p style=\"margin:16px 0 0;font-size:13px;color:#5b6472\">").append(escape(text(locale, "linkFallback")))
                .append("<br><span style=\"word-break:break-all\">").append(escape(link)).append("</span></p>")
                .append("</div><p style=\"max-width:520px;margin:12px auto 0;font-size:12px;color:#5b6472\">")
                .append(escape(footer)).append("</p></body></html>");
        return new MailContent(text(locale, kind + ".subject"), plain, html.toString());
    }

    private String text(Locale locale, String key, Object... args) {
        return messages.getMessage(key, args, locale);
    }

    private static String paragraph(String text) {
        return "<p style=\"margin:0 0 12px\">" + escape(text) + "</p>";
    }

    private static String escape(String value) {
        return HtmlUtils.htmlEscape(value, "UTF-8");
    }

    private static Locale locale(String language) {
        String code = language == null ? "en" : language.toLowerCase(Locale.ROOT);
        return Locale.of(LANGUAGES.contains(code) ? code : "en");
    }
}
