package com.fiberglassaa.mail;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.context.ApplicationEventPublisher;

class MailTemplatesTest {

    private static final String LINK = "https://admin.example.test/reset-password#token=abc_DEF-123";

    private final MailTemplates templates = new MailTemplates();

    @ParameterizedTest
    @ValueSource(strings = {"en", "de", "sq"})
    void everyLanguageRendersBothEmailsWithoutPersonalDataInTheSubject(String language) {
        MailContent reset = templates.passwordReset(language, "Anna Weber", "Fiber AG", LINK, 60);
        MailContent invitation = templates.invitation(language, "Anna Weber", "Fiber AG", "anna@example.test", LINK,
                Instant.parse("2026-12-10T08:00:00Z"), ZoneId.of("Europe/Berlin"));
        for (MailContent content : new MailContent[] {reset, invitation}) {
            assertThat(content.subject()).isNotBlank().doesNotContain("Anna").doesNotContain("Fiber");
            assertThat(content.text()).contains("Anna Weber").contains(LINK).contains("Fiber AG")
                    .doesNotContain("{0}").doesNotContain("{1}");
            assertThat(content.html()).contains("href=\"" + LINK + "\"").contains("lang=\"" + language + "\"");
        }
        assertThat(reset.text()).contains("60");
        assertThat(invitation.text()).contains("anna@example.test");
    }

    @Test
    void unknownLanguagesFallBackToEnglish() {
        assertThat(templates.passwordReset("fr", "A", "B", LINK, 60).subject()).isEqualTo("Reset your password");
        assertThat(templates.passwordReset("de", "A", "B", LINK, 60).subject()).isEqualTo("Passwort zurücksetzen");
        assertThat(templates.passwordReset("sq", "A", "B", LINK, 60).subject()).isEqualTo("Rivendos fjalëkalimin");
    }

    @Test
    void namesAreEscapedInTheHtml() {
        MailContent content = templates.passwordReset("en", "<b>Eve</b> & Co", "Fiber", LINK, 60);
        assertThat(content.html()).contains("&lt;b&gt;Eve&lt;/b&gt; &amp; Co").doesNotContain("<b>Eve</b>");
        assertThat(content.text()).contains("<b>Eve</b> & Co");
    }

    @Test
    void withoutAMailServerNothingIsSentAndLinksStillBuild() {
        ApplicationEventPublisher events = event -> {
            throw new AssertionError("no delivery may be reported");
        };
        MailService service = new MailService(new StaticListableBeanFactory().getBeanProvider(
                org.springframework.mail.javamail.JavaMailSender.class),
                new MailProperties("no-reply@example.test", "https://admin.example.test/"), events);
        assertThat(service.configured()).isFalse();
        service.sendAfterCommit(new OutgoingMail("anna@example.test",
                templates.passwordReset("en", "A", "B", LINK, 60), "TEST", java.util.UUID.randomUUID()));
        assertThat(service.webAdminLink("reset-password", "tok")).isEqualTo(
                "https://admin.example.test/reset-password#token=tok");
    }
}
