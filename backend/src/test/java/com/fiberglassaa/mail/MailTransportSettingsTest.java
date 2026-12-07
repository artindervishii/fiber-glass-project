package com.fiberglassaa.mail;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.mail.autoconfigure.MailSenderAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/** The SMTP transport application.yml configures: TLS for real providers, plain SMTP for Mailpit still possible. */
class MailTransportSettingsTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(MailSenderAutoConfiguration.class))
            .withPropertyValues("MAIL_HOST=smtp.example.test");

    @Test
    void startTlsIsUsedWhenTheServerOffersItAndSslIsOffByDefault() {
        runner.run(context -> {
            Properties properties = javaMailProperties(context.getBean(JavaMailSender.class));
            assertThat(properties.getProperty("mail.smtp.starttls.enable")).isEqualTo("true");
            assertThat(properties.getProperty("mail.smtp.starttls.required")).isNull();
            assertThat(properties.getProperty("mail.smtp.ssl.enable")).isEqualTo("false");
            assertThat(((JavaMailSenderImpl) context.getBean(JavaMailSender.class)).getPort()).isEqualTo(587);
        });
    }

    @Test
    void sslFromTheFirstByteForPort465() {
        runner.withPropertyValues("MAIL_PORT=465", "MAIL_SSL=true", "MAIL_STARTTLS=false").run(context -> {
            Properties properties = javaMailProperties(context.getBean(JavaMailSender.class));
            assertThat(properties.getProperty("mail.smtp.ssl.enable")).isEqualTo("true");
            assertThat(properties.getProperty("mail.smtp.starttls.enable")).isEqualTo("false");
            assertThat(((JavaMailSenderImpl) context.getBean(JavaMailSender.class)).getPort()).isEqualTo(465);
        });
    }

    private static Properties javaMailProperties(JavaMailSender sender) {
        return ((JavaMailSenderImpl) sender).getJavaMailProperties();
    }
}
