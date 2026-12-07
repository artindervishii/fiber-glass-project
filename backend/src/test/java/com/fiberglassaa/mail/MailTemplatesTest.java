package com.fiberglassaa.mail;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.mail.MailTemplates.PasswordChange;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.mail.javamail.JavaMailSender;

class MailTemplatesTest {

    private static final String LINK = "https://admin.example.test/reset-password#token=abc_DEF-123";
    private static final String FORGOT = "https://admin.example.test/forgot-password";
    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final Instant EXPIRES = Instant.parse("2026-12-10T08:00:00Z");

    private final MailTemplates templates = new MailTemplates();
    private final MailBrand brand = MailBrand.named("Fiber AG");

    private MailContent invitation(String language, String dashboardUrl, String appUrl) {
        return templates.invitation(brand, language, new MailTemplates.Invitation("Anna", "anna@example.test",
                "FG-1042", LINK, EXPIRES, BERLIN, dashboardUrl, appUrl));
    }

    private List<MailContent> everyEmail(String language) {
        return List.of(
                invitation(language, "https://admin.example.test/sign-in", "https://apps.example.test/fg"),
                templates.passwordReset(brand, language, "Anna", LINK, EXPIRES, Duration.ofMinutes(60), BERLIN),
                templates.passwordChanged(brand, language, "Anna", PasswordChange.CHANGED, EXPIRES, BERLIN, FORGOT),
                templates.passwordChanged(brand, language, "Anna", PasswordChange.RESET, EXPIRES, BERLIN, FORGOT),
                templates.passwordChanged(brand, language, "Anna", PasswordChange.ADMIN_RESET, EXPIRES, BERLIN, null),
                templates.scheduledExport(brand, language, "Anna Weber", "Monthly hours", true,
                        "https://admin.example.test/reports/history", 30));
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "de", "sq"})
    void everyEmailRendersCompletelyInEveryLanguage(String language) {
        for (MailContent content : everyEmail(language)) {
            assertThat(content.subject()).isNotBlank().doesNotContain("Anna").doesNotContain("{");
            assertThat(content.text()).contains("Anna").contains("Fiber AG")
                    .doesNotContain("{0}").doesNotContain("{1}").doesNotContain("''")
                    .contains("\r\n");
            assertThat(content.html()).startsWith("<!DOCTYPE html>").contains("lang=\"" + language + "\"")
                    .contains("prefers-color-scheme:dark").contains("src=\"cid:logo\"")
                    .doesNotContain("{0}").doesNotContain("''").doesNotContain("href=\"http://");
            assertThat(content.inlineImages()).singleElement().satisfies(image -> {
                assertThat(image.contentId()).isEqualTo("logo");
                assertThat(image.contentType()).isEqualTo("image/png");
                assertThat(image.content()).isNotEmpty();
            });
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "de", "sq"})
    void theWelcomeEmailCarriesTheLinkTheLoginsAndTheExpiry(String language) {
        MailContent content = invitation(language, "https://admin.example.test/sign-in", "https://apps.example.test/fg");
        assertThat(content.html()).contains("href=\"" + LINK + "\"")
                .contains("href=\"https://admin.example.test/sign-in\"")
                .contains("href=\"https://apps.example.test/fg\"");
        // Both ways to sign in are named, and the expiry is local time in the employee's zone (09:00 in Berlin).
        assertThat(content.text()).contains("anna@example.test").contains("FG-1042").contains(LINK).contains("09:00");
        assertThat(content.subject()).contains("Fiber AG");
    }

    @Test
    void theWelcomeEmailLeavesOutTheDashboardAndAppLinksWhenThereAreNone() {
        MailContent content = invitation("en", null, null);
        assertThat(content.html()).doesNotContain("/sign-in").doesNotContain("apps.example.test");
        assertThat(content.text()).contains("Open the fiberglass-aa app");
    }

    @Test
    void theResetEmailNamesHowLongTheLinkWorks() {
        MailContent content = templates.passwordReset(brand, "de", "Anna", LINK, EXPIRES, Duration.ofMinutes(60),
                BERLIN);
        assertThat(content.subject()).isEqualTo("Passwort zurücksetzen");
        assertThat(content.text()).contains("60").contains("09:00").contains(LINK);
    }

    @Test
    void afterAnAdministratorsResetThereIsNoResetButton() {
        MailContent admin = templates.passwordChanged(brand, "en", "Anna", PasswordChange.ADMIN_RESET, EXPIRES,
                BERLIN, FORGOT);
        MailContent own = templates.passwordChanged(brand, "en", "Anna", PasswordChange.CHANGED, EXPIRES, BERLIN,
                FORGOT);
        assertThat(admin.html()).doesNotContain(FORGOT).contains("administrator");
        assertThat(own.html()).contains("href=\"" + FORGOT + "\"");
    }

    @Test
    void unknownLanguagesFallBackToEnglish() {
        assertThat(reset("fr").subject()).isEqualTo("Reset your password");
        assertThat(reset("de").subject()).isEqualTo("Passwort zurücksetzen");
        assertThat(reset("sq").subject()).isEqualTo("Rivendos fjalëkalimin");
    }

    @Test
    void namesAreEscapedInTheHtml() {
        MailContent content = templates.passwordReset(MailBrand.named("Fiber <AG>"), "en", "<b>Eve</b> & Co", LINK,
                EXPIRES, Duration.ofMinutes(60), BERLIN);
        assertThat(content.html()).contains("&lt;b&gt;Eve&lt;/b&gt; &amp; Co").doesNotContain("<b>Eve</b>")
                .contains("Fiber &lt;AG&gt;");
        assertThat(content.text()).contains("<b>Eve</b> & Co");
    }

    @Test
    void theCompanysAddressAndContactAppearInTheFooter() {
        MailBrand full = new MailBrand("Fiber AG", "Musterstraße 1", "04109", "Leipzig", "DE", "office@example.test",
                "+49 341 000000", MailBranding.appMark(), false, 40, 40);
        MailContent content = templates.passwordReset(full, "sq", "Anna", LINK, EXPIRES, Duration.ofMinutes(60),
                BERLIN);
        assertThat(content.text()).contains("Musterstraße 1, 04109 Leipzig, Gjermani").contains("office@example.test")
                .contains("+49 341 000000");
        assertThat(content.html()).contains("Musterstraße 1, 04109 Leipzig, Gjermani");
    }

    @Test
    void withoutAMailServerNothingIsSentAndLinksStillBuild() throws InterruptedException {
        ApplicationEventPublisher events = event -> {
            throw new AssertionError("no delivery may be reported");
        };
        MailService service = new MailService(new StaticListableBeanFactory().getBeanProvider(JavaMailSender.class),
                new MailProperties("no-reply@example.test", "https://admin.example.test/", null, 3,
                        Duration.ofSeconds(30), Duration.ofMinutes(15)), events);
        assertThat(service.configured()).isFalse();
        service.sendAfterCommit(new OutgoingMail("anna@example.test", reset("en"), "TEST", UUID.randomUUID()));
        assertThat(service.webAdminLink("reset-password", "tok")).isEqualTo(
                "https://admin.example.test/reset-password#token=tok");
        assertThat(service.mobileAppLink()).isNull();
        service.shutdown();
    }

    private MailContent reset(String language) {
        return templates.passwordReset(brand, language, "A", LINK, EXPIRES, Duration.ofMinutes(60), BERLIN);
    }
}
