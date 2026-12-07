package com.fiberglassaa.mail;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.jspecify.annotations.Nullable;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.stereotype.Component;

/**
 * The emails, in English, German and Albanian (texts in {@code mail/messages*.properties}), all in one layout
 * ({@link MailLayout}). Subjects never carry personal data; no email carries a password.
 */
@Component
public class MailTemplates {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT);

    private static final Set<String> LANGUAGES = Set.of("en", "de", "sq");

    private final ResourceBundleMessageSource messages = new ResourceBundleMessageSource();

    public MailTemplates() {
        messages.setBasename("mail/messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
        // Every text goes through MessageFormat, so a quote is always written twice, with or without arguments.
        messages.setAlwaysUseMessageFormat(true);
    }

    /** How a password came to change, for the confirmation email. */
    public enum PasswordChange {
        /** The person changed it while signed in. */
        CHANGED,
        /** The person set a new one with a reset link. */
        RESET,
        /** An administrator replaced it with a temporary password (which the email never shows). */
        ADMIN_RESET
    }

    /**
     * The welcome email of a new account with its activation link.
     *
     * @param firstName      for the greeting
     * @param email          the registered email, shown as a fact (null: not shown)
     * @param employeeNumber shown as a fact; the app signs in with it
     * @param link           the activation (set-password) link
     * @param expiresAt      when the link stops working, shown in {@code zone}
     * @param dashboardUrl   the dashboard's address, only for accounts whose role opens the dashboard
     * @param appUrl         where to get the app, when the company has set one
     */
    public record Invitation(String firstName, @Nullable String email, String employeeNumber, String link,
                             Instant expiresAt, ZoneId zone, @Nullable String dashboardUrl, @Nullable String appUrl) {
    }

    public MailContent invitation(MailBrand brand, String language, Invitation invitation) {
        Locale locale = locale(language);
        String company = brand.companyName();
        String until = dateTime(locale, invitation.expiresAt(), invitation.zone());
        List<MailLayout.Fact> facts = new ArrayList<>();
        if (invitation.email() != null) {
            facts.add(new MailLayout.Fact(text(locale, "fact.email"), invitation.email()));
        }
        facts.add(new MailLayout.Fact(text(locale, "fact.employeeNumber"), invitation.employeeNumber()));
        List<MailLayout.Step> steps = new ArrayList<>();
        steps.add(MailLayout.Step.of(text(locale, "invitation.step.password")));
        steps.add(new MailLayout.Step(text(locale, "invitation.step.app", text(locale, "appName")),
                invitation.appUrl() == null ? null : text(locale, "invitation.step.appLink"), invitation.appUrl()));
        if (invitation.dashboardUrl() != null) {
            steps.add(new MailLayout.Step(text(locale, "invitation.step.dashboard"), null, invitation.dashboardUrl()));
        }
        return layout(locale, brand, text(locale, "invitation.subject", company),
                text(locale, "invitation.preheader", until))
                .heading(text(locale, "invitation.heading", invitation.firstName()))
                .paragraph(text(locale, "invitation.intro", company))
                .facts(facts)
                .button(text(locale, "invitation.action"), invitation.link())
                .note(text(locale, "invitation.validity", until))
                .section(text(locale, "invitation.howTitle"))
                .steps(steps)
                .note(text(locale, "invitation.ownPassword", company))
                .note(text(locale, "invitation.ignore"))
                .fallback(text(locale, "linkFallback"), invitation.link())
                .build();
    }

    /** A password-reset link that works once, for {@code validity}, until {@code expiresAt}. */
    public MailContent passwordReset(MailBrand brand, String language, String firstName, String link,
                                     Instant expiresAt, Duration validity, ZoneId zone) {
        Locale locale = locale(language);
        return layout(locale, brand, text(locale, "passwordReset.subject"),
                text(locale, "passwordReset.preheader", validity.toMinutes()))
                .heading(text(locale, "passwordReset.heading"))
                .paragraph(text(locale, "greeting", firstName))
                .paragraph(text(locale, "passwordReset.intro", brand.companyName()))
                .button(text(locale, "passwordReset.action"), link)
                .note(text(locale, "passwordReset.validity", validity.toMinutes(), time(expiresAt, zone)))
                .note(text(locale, "passwordReset.signedOut"))
                .note(text(locale, "passwordReset.ignore"))
                .fallback(text(locale, "linkFallback"), link)
                .build();
    }

    /**
     * Confirms a password change. {@code resetLink} (the dashboard's "forgot password" page) is offered for "this
     * wasn't me", except after an administrator's reset, where the person contacts the administrator.
     */
    public MailContent passwordChanged(MailBrand brand, String language, String firstName, PasswordChange how,
                                       Instant at, ZoneId zone, @Nullable String resetLink) {
        Locale locale = locale(language);
        String key = "passwordChanged." + how.name();
        MailLayout layout = layout(locale, brand, text(locale, "passwordChanged.subject"),
                text(locale, key + ".preheader"))
                .heading(text(locale, "passwordChanged.heading"))
                .paragraph(text(locale, "greeting", firstName))
                .paragraph(text(locale, key + ".intro", brand.companyName(), dateTime(locale, at, zone)))
                .note(text(locale, key + ".signedOut"));
        if (how == PasswordChange.ADMIN_RESET || resetLink == null) {
            layout.note(text(locale, "passwordChanged.notYou.admin"));
        } else {
            layout.note(text(locale, "passwordChanged.wasYou"))
                    .note(text(locale, "passwordChanged.notYou"))
                    .button(text(locale, "passwordChanged.action"), resetLink);
        }
        return layout.build();
    }

    /**
     * A scheduled export finished: ready in the export history (kept {@code keptDays}) or failed. Links to the
     * history, never to or with the file.
     */
    public MailContent scheduledExport(MailBrand brand, String language, String name, String scheduleName,
                                       boolean ready, String link, long keptDays) {
        Locale locale = locale(language);
        String kind = ready ? "scheduledExportReady" : "scheduledExportFailed";
        return layout(locale, brand, text(locale, kind + ".subject"), text(locale, kind + ".intro", scheduleName))
                .heading(text(locale, kind + ".subject"))
                .paragraph(text(locale, "greeting", name))
                .paragraph(text(locale, kind + ".intro", scheduleName))
                .button(text(locale, kind + ".action"), link)
                .note(ready ? text(locale, kind + ".kept", keptDays) : text(locale, kind + ".next"))
                .note(text(locale, "scheduledExport.manage"))
                .fallback(text(locale, "linkFallback"), link)
                .build();
    }

    private MailLayout layout(Locale locale, MailBrand brand, String subject, String preheader) {
        MailLayout layout = new MailLayout(locale, brand, subject, preheader);
        List<String> contact = new ArrayList<>();
        if (brand.supportEmail() != null) {
            contact.add(brand.supportEmail());
        }
        if (brand.supportPhone() != null) {
            contact.add(brand.supportPhone());
        }
        if (!contact.isEmpty()) {
            layout.footerLine(text(locale, "footer.contact", String.join(" · ", contact)));
        }
        return layout.footerLine(text(locale, "footer.automatic"));
    }

    /** "14 December 2026, 10:00 (Central European Time)" in the reader's language and time zone. */
    static String dateTime(Locale locale, Instant instant, ZoneId zone) {
        String date = DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(formatLocale(locale))
                .withZone(zone).format(instant);
        return date + ", " + time(instant, zone) + " (" + zone.getDisplayName(TextStyle.FULL, locale) + ")";
    }

    /** Always the 24-hour clock, as used at work in Germany, Kosovo and Albania ("09:00", never "9:00 AM"). */
    private static String time(Instant instant, ZoneId zone) {
        return TIME.withZone(zone).format(instant);
    }

    /** English dates as written in Europe (day first): the company works in Germany. */
    private static Locale formatLocale(Locale locale) {
        return "en".equals(locale.getLanguage()) ? Locale.UK : locale;
    }

    private String text(Locale locale, String key, Object... args) {
        return messages.getMessage(key, args, locale);
    }

    static Locale locale(@Nullable String language) {
        String code = language == null ? "en" : language.toLowerCase(Locale.ROOT);
        return Locale.of(LANGUAGES.contains(code) ? code : "en");
    }
}
