package com.fiberglassaa.mail;

import com.fiberglassaa.organization.CompanyLogoService;
import com.fiberglassaa.organization.CompanyProfile;
import com.fiberglassaa.organization.CompanySettingsService;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import javax.imageio.ImageIO;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/** The company's name, address, contact and logo for the emails, read fresh for each email. */
@Component
public class MailBranding {

    private static final Logger log = LoggerFactory.getLogger(MailBranding.class);

    static final String LOGO_CONTENT_ID = "logo";
    private static final byte[] APP_MARK = load("/mail/logo-mark.png");

    private final CompanySettingsService settings;
    private final CompanyLogoService logos;

    public MailBranding(CompanySettingsService settings, CompanyLogoService logos) {
        this.settings = settings;
        this.logos = logos;
    }

    @Transactional(readOnly = true)
    public MailBrand current() {
        CompanyProfile profile = settings.profile();
        MailContent.InlineImage logo = logos.current()
                .map(found -> new MailContent.InlineImage(LOGO_CONTENT_ID, found.content(), found.contentType()))
                .orElse(null);
        int[] size = logo == null ? null : displaySize(logo.content());
        if (size == null) {
            logo = null;
            size = new int[] {MailBrand.LOGO_HEIGHT, MailBrand.LOGO_HEIGHT};
        }
        return new MailBrand(profile.companyName(), blankToNull(profile.addressStreet()),
                blankToNull(profile.addressPostcode()), blankToNull(profile.companyCity()),
                blankToNull(profile.addressCountry()), blankToNull(profile.supportEmail()),
                blankToNull(profile.supportPhone()), logo != null ? logo : appMark(), logo != null, size[0], size[1]);
    }

    /** Width and height to show a logo at: 40 px high, at most 200 px wide; null when the image cannot be read. */
    static int @Nullable [] displaySize(byte[] image) {
        try {
            BufferedImage read = ImageIO.read(new ByteArrayInputStream(image));
            if (read == null || read.getWidth() <= 0 || read.getHeight() <= 0) {
                return null;
            }
            double scale = Math.min((double) MailBrand.LOGO_HEIGHT / read.getHeight(),
                    (double) MailBrand.MAX_LOGO_WIDTH / read.getWidth());
            return new int[] {Math.max(1, (int) Math.round(read.getWidth() * scale)),
                    Math.max(1, (int) Math.round(read.getHeight() * scale))};
        } catch (IOException ex) {
            log.warn("The company logo could not be read ({}); emails show the app mark", ex.getClass().getSimpleName());
            return null;
        }
    }

    /** The app's mark (navy tile), rasterised from {@code design/assets/logo-app-icon.svg}. */
    public static MailContent.InlineImage appMark() {
        return new MailContent.InlineImage(LOGO_CONTENT_ID, APP_MARK.clone(), "image/png");
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return StringUtils.hasText(value) ? value.strip() : null;
    }

    private static byte[] load(String path) {
        try (InputStream in = MailBranding.class.getResourceAsStream(path)) {
            if (in == null) {
                throw new IllegalStateException(path + " is missing");
            }
            return in.readAllBytes();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
