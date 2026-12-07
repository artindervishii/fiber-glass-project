package com.fiberglassaa.mail;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jspecify.annotations.Nullable;

/**
 * Who the emails come from, as Settings › Company describes the company.
 *
 * @param companyName  shown beside the logo and in the footer
 * @param street       street address, or null
 * @param postcode     postcode, or null
 * @param city         city, or null
 * @param countryCode  ISO 3166 country code, or null
 * @param supportEmail where questions go, or null
 * @param supportPhone where questions go, or null
 * @param logo         the company's logo from Settings, else the app's mark
 * @param companyLogo  true when {@code logo} is the company's own (it then stands alone, without the name)
 * @param logoWidth    display width of the logo in CSS pixels
 * @param logoHeight   display height of the logo in CSS pixels
 */
public record MailBrand(String companyName, @Nullable String street, @Nullable String postcode,
                        @Nullable String city, @Nullable String countryCode, @Nullable String supportEmail,
                        @Nullable String supportPhone, MailContent.InlineImage logo, boolean companyLogo,
                        int logoWidth, int logoHeight) {

    /** Display height of the logo; a wide company logo is narrowed to {@link #MAX_LOGO_WIDTH} instead. */
    static final int LOGO_HEIGHT = 40;
    static final int MAX_LOGO_WIDTH = 200;

    /** A brand with only a name and the app's mark (tests, previews). */
    public static MailBrand named(String companyName) {
        return new MailBrand(companyName, null, null, null, null, null, null, MailBranding.appMark(), false,
                LOGO_HEIGHT, LOGO_HEIGHT);
    }

    /** "Musterstraße 1, 04109 Leipzig, Germany", with the country named in the email's language; null when empty. */
    @Nullable String addressLine(Locale locale) {
        List<String> parts = new ArrayList<>();
        if (street != null) {
            parts.add(street);
        }
        String town = String.join(" ", present(postcode, city));
        if (!town.isEmpty()) {
            parts.add(town);
        }
        if (countryCode != null) {
            String country = Locale.of("", countryCode).getDisplayCountry(locale);
            parts.add(country.isBlank() ? countryCode : country);
        }
        return parts.isEmpty() ? null : String.join(", ", parts);
    }

    private static List<String> present(@Nullable String... values) {
        List<String> result = new ArrayList<>();
        for (String value : values) {
            if (value != null) {
                result.add(value);
            }
        }
        return result;
    }
}
