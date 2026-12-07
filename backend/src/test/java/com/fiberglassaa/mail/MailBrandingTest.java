package com.fiberglassaa.mail;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.mail.MailTemplates.PasswordChange;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Instant;
import java.time.ZoneId;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class MailBrandingTest {

    private static byte[] png(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB), "png", out);
        return out.toByteArray();
    }

    @Test
    void aCompanyLogoIsShownFortyPixelsHighAndAtMostTwoHundredWide() throws IOException {
        assertThat(MailBranding.displaySize(png(400, 100))).containsExactly(160, 40);
        assertThat(MailBranding.displaySize(png(60, 60))).containsExactly(40, 40);
        // A very wide logo is narrowed instead, keeping its proportions.
        assertThat(MailBranding.displaySize(png(1000, 100))).containsExactly(200, 20);
    }

    @Test
    void anUnreadableLogoFallsBackToTheAppMark() {
        assertThat(MailBranding.displaySize(new byte[] {1, 2, 3})).isNull();
        assertThat(MailBranding.appMark().content()).isNotEmpty();
    }

    @Test
    void theCompanysOwnLogoStandsAloneAtItsDisplaySize() throws IOException {
        MailBrand brand = new MailBrand("Fiber AG", null, null, null, null, null, null,
                new MailContent.InlineImage("logo", png(400, 100), "image/png"), true, 160, 40);
        MailContent content = new MailTemplates().passwordChanged(brand, "en", "Anna", PasswordChange.CHANGED,
                Instant.parse("2026-12-07T08:00:00Z"), ZoneId.of("Europe/Berlin"), "https://admin.example.test/x");
        assertThat(content.html()).contains("src=\"cid:logo\"").contains("width=\"160\"").contains("height=\"40\"")
                .contains("alt=\"Fiber AG\"");
        assertThat(content.inlineImages()).singleElement()
                .satisfies(image -> assertThat(image.content()).isEqualTo(png(400, 100)));
    }
}
