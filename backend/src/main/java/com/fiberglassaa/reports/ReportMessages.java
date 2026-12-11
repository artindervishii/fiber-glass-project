package com.fiberglassaa.reports;

import java.util.List;
import java.util.Locale;
import org.jspecify.annotations.Nullable;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.stereotype.Component;

/**
 * The words of report files in English, German and Albanian ({@code reports/messages*.properties}), read the same
 * way as the emails' texts: UTF-8 bundles, English as the fallback, every text through MessageFormat.
 */
@Component
class ReportMessages {

    /** The languages report files are written in, as the API names them. */
    static final List<String> LANGUAGES = List.of("en", "de", "sq");
    static final String DEFAULT_LANGUAGE = "en";

    private final ResourceBundleMessageSource messages = new ResourceBundleMessageSource();

    ReportMessages() {
        messages.setBasename("reports/messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setFallbackToSystemLocale(false);
        // Every text goes through MessageFormat, so a quote is always written twice, with or without arguments.
        messages.setAlwaysUseMessageFormat(true);
    }

    /** The words and date formats of files in {@code language}; anything but en, de or sq gets English. */
    ReportText text(@Nullable String language) {
        return new ReportText(messages, Locale.of(resolve(language, null)));
    }

    /**
     * The language of a file: the one asked for, else the fallback (the user's saved language, which is the
     * company's default when they saved none), else English.
     */
    static String resolve(@Nullable String requested, @Nullable String fallback) {
        if (requested != null && LANGUAGES.contains(requested)) {
            return requested;
        }
        if (fallback != null && LANGUAGES.contains(fallback)) {
            return fallback;
        }
        return DEFAULT_LANGUAGE;
    }
}
