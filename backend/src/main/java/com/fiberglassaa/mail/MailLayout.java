package com.fiberglassaa.mail;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jspecify.annotations.Nullable;
import org.springframework.web.util.HtmlUtils;

/**
 * The one layout of every email: logo and company name, a card with the content, a footer with the company's
 * address. HTML for email clients (tables, inline styles, 600 px wide, a {@code <style>} block only for phone width
 * and dark mode, so clients that drop it still show the light design) and the same content as plain text.
 * Colours and type follow the dashboard's tokens ({@code web-admin/src/theme}): neutral surfaces, the navy ink as
 * the one primary button (inverted in dark mode), cyan only for the thin accent and text links. Fonts come from the
 * reader's system; nothing is loaded from elsewhere. Every text is escaped here.
 */
final class MailLayout {

    // Light theme (tokens.css): background-app, surface-default, surface-sunken, border-default, text-*, accent.
    private static final String BG = "#f6f7f9";
    private static final String SURFACE = "#ffffff";
    private static final String SUNKEN = "#f1f3f6";
    private static final String BORDER = "#d9dde3";
    private static final String TEXT = "#0b1426";
    private static final String TEXT_SECONDARY = "#475467";
    private static final String TEXT_TERTIARY = "#5f6b7e";
    private static final String LINK = "#006e8a";
    private static final String ACCENT = "#0391b4";
    private static final String PRIMARY = "#0b1426";
    private static final String ON_PRIMARY = "#ffffff";
    private static final String HEADING_FONT = "Manrope,'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,"
            + "'Helvetica Neue',Helvetica,Arial,sans-serif";
    private static final String BODY_FONT = "Inter,'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,"
            + "'Helvetica Neue',Helvetica,Arial,sans-serif";
    private static final String CRLF = "\r\n";

    /** Dark theme (tokens.css dark values) and phone width; clients without {@code <style>} keep the light design. */
    private static final String STYLE = """
            :root{color-scheme:light dark;supported-color-schemes:light dark}
            body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}
            a{color:#006e8a}
            @media (max-width:620px){
            .fg-outer{padding:20px 12px 28px !important}
            .fg-card{padding:28px 20px 24px !important}
            .fg-h1{font-size:22px !important;line-height:30px !important}
            .fg-btn-table{width:100% !important}
            .fg-btn-link{display:block !important;text-align:center !important}
            }
            @media (prefers-color-scheme:dark){
            .fg-bg{background:#0d131e !important}
            .fg-card{background:#141b28 !important;border-color:#2b3546 !important}
            .fg-sunken{background:#10161f !important;border-color:#2b3546 !important}
            .fg-text{color:#e7ebf1 !important}
            .fg-muted{color:#aeb7c4 !important}
            .fg-faint{color:#8d98a9 !important}
            .fg-rule{border-color:#2b3546 !important}
            .fg-link{color:#5ccfea !important}
            .fg-accent{background:#2cc8ec !important}
            .fg-btn{background:#e7ebf1 !important}
            .fg-btn-link{color:#0b1426 !important}
            .fg-plate{background:#ffffff !important;border-radius:6px !important;padding:6px !important}
            }""";

    /** A label and its value, e.g. "Employee number" and "FG-1042". */
    record Fact(String label, String value) {
    }

    /** One numbered step; {@code url} turns {@code linkLabel} (or the URL itself) into a link after the text. */
    record Step(String text, @Nullable String linkLabel, @Nullable String url) {

        static Step of(String text) {
            return new Step(text, null, null);
        }
    }

    private sealed interface Block permits Heading, Paragraph, Facts, Button, Note, Section, Steps, Fallback {
    }

    private record Heading(String text) implements Block {
    }

    private record Paragraph(String text) implements Block {
    }

    private record Facts(List<Fact> facts) implements Block {
    }

    private record Button(String label, String url) implements Block {
    }

    private record Note(String text) implements Block {
    }

    private record Section(String title) implements Block {
    }

    private record Steps(List<Step> steps) implements Block {
    }

    private record Fallback(String intro, String url) implements Block {
    }

    private final Locale locale;
    private final MailBrand brand;
    private final String subject;
    private final String preheader;
    private final List<Block> blocks = new ArrayList<>();
    private final List<String> footer = new ArrayList<>();

    MailLayout(Locale locale, MailBrand brand, String subject, String preheader) {
        this.locale = locale;
        this.brand = brand;
        this.subject = subject;
        this.preheader = preheader;
    }

    MailLayout heading(String text) {
        blocks.add(new Heading(text));
        return this;
    }

    MailLayout paragraph(String text) {
        blocks.add(new Paragraph(text));
        return this;
    }

    MailLayout facts(List<Fact> facts) {
        if (!facts.isEmpty()) {
            blocks.add(new Facts(List.copyOf(facts)));
        }
        return this;
    }

    MailLayout button(String label, String url) {
        blocks.add(new Button(label, url));
        return this;
    }

    MailLayout note(String text) {
        blocks.add(new Note(text));
        return this;
    }

    MailLayout section(String title) {
        blocks.add(new Section(title));
        return this;
    }

    MailLayout steps(List<Step> steps) {
        blocks.add(new Steps(List.copyOf(steps)));
        return this;
    }

    /** "If the button does not work, copy this link": small, below a rule. */
    MailLayout fallback(String intro, String url) {
        blocks.add(new Fallback(intro, url));
        return this;
    }

    /** A footer line under the company's name and address, e.g. "This email was sent automatically". */
    MailLayout footerLine(String text) {
        footer.add(text);
        return this;
    }

    MailContent build() {
        return new MailContent(subject, text(), html(), List.of(brand.logo()));
    }

    // Plain text ------------------------------------------------------------------------------------------------

    private String text() {
        StringBuilder out = new StringBuilder(1024);
        for (Block block : blocks) {
            switch (block) {
                case Heading heading -> out.append(heading.text()).append(CRLF).append(CRLF);
                case Paragraph paragraph -> out.append(paragraph.text()).append(CRLF).append(CRLF);
                case Note note -> out.append(note.text()).append(CRLF).append(CRLF);
                case Facts facts -> {
                    facts.facts().forEach(fact -> out.append(fact.label()).append(": ").append(fact.value()).append(CRLF));
                    out.append(CRLF);
                }
                case Button button -> out.append(button.label()).append(':').append(CRLF).append(button.url())
                        .append(CRLF).append(CRLF);
                case Section section -> out.append(section.title().toUpperCase(locale)).append(CRLF);
                case Steps steps -> {
                    for (int i = 0; i < steps.steps().size(); i++) {
                        Step step = steps.steps().get(i);
                        out.append(i + 1).append(". ").append(step.text());
                        if (step.url() != null) {
                            out.append(' ').append(step.url());
                        }
                        out.append(CRLF);
                    }
                    out.append(CRLF);
                }
                case Fallback fallback -> {
                    // The plain text already shows the link next to its button.
                }
            }
        }
        out.append("--").append(CRLF).append(brand.companyName()).append(CRLF);
        String address = brand.addressLine(locale);
        if (address != null) {
            out.append(address).append(CRLF);
        }
        footer.forEach(line -> out.append(line).append(CRLF));
        return out.toString();
    }

    // HTML -------------------------------------------------------------------------------------------------------

    private String html() {
        StringBuilder html = new StringBuilder(8192)
                .append("<!DOCTYPE html><html lang=\"").append(locale.getLanguage()).append("\" dir=\"ltr\"")
                .append(" xmlns=\"http://www.w3.org/1999/xhtml\"><head><meta charset=\"utf-8\">")
                .append("<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">")
                .append("<meta name=\"x-apple-disable-message-reformatting\">")
                .append("<meta name=\"color-scheme\" content=\"light dark\">")
                .append("<meta name=\"supported-color-schemes\" content=\"light dark\">")
                .append("<meta name=\"format-detection\" content=\"telephone=no,date=no,address=no,email=no\">")
                .append("<title>").append(escape(subject)).append("</title><style>").append(STYLE)
                .append("</style></head>")
                .append("<body class=\"fg-bg\" style=\"margin:0;padding:0;background:").append(BG).append(";\">")
                // Preview text in the inbox list, then padding so the body text does not follow it there.
                .append("<div style=\"display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;")
                .append("line-height:1px;color:").append(BG).append(";opacity:0;\">").append(escape(preheader))
                .append("&#8199;&#847;".repeat(40)).append("</div>")
                .append("<table role=\"presentation\" class=\"fg-bg\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"")
                .append(" border=\"0\" bgcolor=\"").append(BG).append("\" style=\"background:").append(BG)
                .append(";\"><tr><td class=\"fg-outer\" align=\"center\" style=\"padding:32px 16px 40px;\">")
                .append("<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"")
                .append(" style=\"width:100%;max-width:600px;\">");
        header(html);
        html.append("<tr><td class=\"fg-card\" style=\"background:").append(SURFACE).append(";border:1px solid ")
                .append(BORDER).append(";border-radius:12px;padding:40px 40px 32px;\">")
                .append("<div class=\"fg-accent\" style=\"width:32px;height:3px;line-height:3px;font-size:3px;")
                .append("background:").append(ACCENT).append(";border-radius:2px;margin:0 0 20px;\">&nbsp;</div>");
        for (Block block : blocks) {
            switch (block) {
                case Heading heading -> html.append("<h1 class=\"fg-text fg-h1\" style=\"margin:0 0 12px;font-family:")
                        .append(HEADING_FONT).append(";font-size:24px;line-height:32px;font-weight:600;color:")
                        .append(TEXT).append(";letter-spacing:-0.2px;\">").append(escape(heading.text())).append("</h1>");
                case Paragraph paragraph -> html.append("<p class=\"fg-text\" style=\"margin:0 0 16px;font-family:")
                        .append(BODY_FONT).append(";font-size:16px;line-height:24px;font-weight:400;color:").append(TEXT)
                        .append(";\">").append(escape(paragraph.text())).append("</p>");
                case Note note -> html.append("<p class=\"fg-muted\" style=\"margin:0 0 16px;font-family:")
                        .append(BODY_FONT).append(";font-size:14px;line-height:21px;color:").append(TEXT_SECONDARY)
                        .append(";\">").append(escape(note.text())).append("</p>");
                case Facts facts -> facts(html, facts.facts());
                case Button button -> button(html, button);
                case Section section -> html.append("<h2 class=\"fg-text\" style=\"margin:28px 0 12px;font-family:")
                        .append(HEADING_FONT).append(";font-size:16px;line-height:24px;font-weight:600;color:")
                        .append(TEXT).append(";\">").append(escape(section.title())).append("</h2>");
                case Steps steps -> steps(html, steps.steps());
                case Fallback fallback -> html.append("<p class=\"fg-faint fg-rule\" style=\"margin:28px 0 0;")
                        .append("padding:20px 0 0;border-top:1px solid ").append(BORDER).append(";font-family:")
                        .append(BODY_FONT).append(";font-size:13px;line-height:20px;color:").append(TEXT_TERTIARY)
                        .append(";\">").append(escape(fallback.intro())).append("<br><a class=\"fg-link\" href=\"")
                        .append(escape(fallback.url())).append("\" style=\"color:").append(LINK)
                        .append(";word-break:break-all;text-decoration:underline;\">").append(escape(fallback.url()))
                        .append("</a></p>");
            }
        }
        html.append("</td></tr>");
        footer(html);
        return html.append("</table></td></tr></table></body></html>").toString();
    }

    private void header(StringBuilder html) {
        String image = "<img src=\"cid:" + brand.logo().contentId() + "\" width=\"" + brand.logoWidth()
                + "\" height=\"" + brand.logoHeight() + "\" alt=\"" + (brand.companyLogo() ? escape(brand.companyName()) : "")
                + "\" style=\"display:block;border:0;outline:none;text-decoration:none;width:" + brand.logoWidth()
                + "px;height:" + brand.logoHeight() + "px;\">";
        html.append("<tr><td style=\"padding:0 4px 20px;\"><table role=\"presentation\" cellpadding=\"0\"")
                .append(" cellspacing=\"0\" border=\"0\"><tr>");
        if (brand.companyLogo()) {
            html.append("<td class=\"fg-plate\" style=\"padding:0;\">").append(image).append("</td>");
        } else {
            html.append("<td style=\"padding:0;\">").append(image).append("</td>")
                    .append("<td class=\"fg-text\" style=\"padding:0 0 0 12px;font-family:").append(HEADING_FONT)
                    .append(";font-size:17px;line-height:24px;font-weight:600;color:").append(TEXT).append(";\">")
                    .append(escape(brand.companyName())).append("</td>");
        }
        html.append("</tr></table></td></tr>");
    }

    private static void facts(StringBuilder html, List<Fact> facts) {
        html.append("<table role=\"presentation\" class=\"fg-sunken\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"")
                .append(" border=\"0\" style=\"margin:4px 0 24px;background:").append(SUNKEN)
                .append(";border:1px solid ").append(SUNKEN).append(";border-radius:8px;\">");
        for (int i = 0; i < facts.size(); i++) {
            Fact fact = facts.get(i);
            String rule = i == 0 ? "" : "border-top:1px solid " + BORDER + ";";
            html.append("<tr><td class=\"fg-rule\" style=\"padding:12px 16px;").append(rule).append("\">")
                    .append("<div class=\"fg-muted\" style=\"font-family:").append(BODY_FONT)
                    .append(";font-size:13px;line-height:18px;color:").append(TEXT_SECONDARY).append(";\">")
                    .append(escape(fact.label())).append("</div><div class=\"fg-text\" style=\"font-family:")
                    .append(BODY_FONT).append(";font-size:15px;line-height:22px;font-weight:500;color:").append(TEXT)
                    .append(";overflow-wrap:break-word;word-wrap:break-word;\">").append(escape(fact.value())).append("</div></td></tr>");
        }
        html.append("</table>");
    }

    private static void button(StringBuilder html, Button button) {
        html.append("<table role=\"presentation\" class=\"fg-btn-table\" cellpadding=\"0\" cellspacing=\"0\"")
                .append(" border=\"0\" style=\"margin:8px 0 20px;\"><tr><td class=\"fg-btn\" align=\"center\" bgcolor=\"")
                .append(PRIMARY).append("\" style=\"border-radius:8px;background:").append(PRIMARY).append(";\">")
                .append("<a class=\"fg-btn-link\" href=\"").append(escape(button.url()))
                .append("\" target=\"_blank\" rel=\"noopener\" style=\"display:inline-block;padding:14px 28px;")
                .append("font-family:").append(BODY_FONT).append(";font-size:16px;line-height:20px;font-weight:600;")
                .append("color:").append(ON_PRIMARY).append(";text-decoration:none;border-radius:8px;\">")
                .append(escape(button.label())).append("</a></td></tr></table>");
    }

    private static void steps(StringBuilder html, List<Step> steps) {
        html.append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"")
                .append(" style=\"margin:0 0 8px;\">");
        for (int i = 0; i < steps.size(); i++) {
            Step step = steps.get(i);
            html.append("<tr><td class=\"fg-muted\" valign=\"top\" width=\"24\" style=\"width:24px;padding:0 0 12px;")
                    .append("font-family:").append(BODY_FONT).append(";font-size:15px;line-height:23px;font-weight:600;")
                    .append("color:").append(TEXT_SECONDARY).append(";font-variant-numeric:tabular-nums;\">")
                    .append(i + 1).append(".</td><td class=\"fg-text\" valign=\"top\" style=\"padding:0 0 12px;")
                    .append("font-family:").append(BODY_FONT).append(";font-size:15px;line-height:23px;color:")
                    .append(TEXT).append(";\">").append(escape(step.text()));
            if (step.url() != null) {
                // A label never breaks inside a word; a bare address moves to its own line and breaks only if it
                // is still too long there.
                String label = step.linkLabel() != null ? step.linkLabel() : step.url();
                String wrap = step.linkLabel() != null ? "white-space:nowrap;"
                        : "overflow-wrap:break-word;word-wrap:break-word;";
                html.append(' ').append("<a class=\"fg-link\" href=\"").append(escape(step.url()))
                        .append("\" target=\"_blank\" rel=\"noopener\" style=\"color:").append(LINK)
                        .append(";text-decoration:underline;").append(wrap).append("\">").append(escape(label))
                        .append("</a>");
            }
            html.append("</td></tr>");
        }
        html.append("</table>");
    }

    private void footer(StringBuilder html) {
        html.append("<tr><td style=\"padding:24px 8px 0;font-family:").append(BODY_FONT)
                .append(";font-size:12px;line-height:18px;color:").append(TEXT_TERTIARY).append(";\" class=\"fg-faint\">")
                .append("<div style=\"font-weight:600;\">").append(escape(brand.companyName())).append("</div>");
        String address = brand.addressLine(locale);
        if (address != null) {
            html.append("<div>").append(escape(address)).append("</div>");
        }
        footer.forEach(line -> html.append("<div style=\"margin-top:8px;\">").append(escape(line)).append("</div>"));
        html.append("</td></tr>");
    }

    static String escape(String value) {
        return HtmlUtils.htmlEscape(value, "UTF-8");
    }
}
