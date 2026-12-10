package com.fiberglassaa.notifications;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.support.ResourceBundleMessageSource;

/**
 * Push texts kept in {@code notifications/push-messages*.properties} (English, German, Albanian, with the same keys).
 * A key missing in one language fails at startup, never at sending time.
 */
final class PushTexts {

    static final String BASENAME = "notifications/push-messages";
    static final java.util.List<String> LANGUAGES = java.util.List.of("en", "de", "sq");

    private static final ResourceBundleMessageSource MESSAGES = new ResourceBundleMessageSource();

    static {
        MESSAGES.setBasename(BASENAME);
        MESSAGES.setDefaultEncoding("UTF-8");
        MESSAGES.setFallbackToSystemLocale(false);
        MESSAGES.setUseCodeAsDefaultMessage(false);
    }

    private PushTexts() {
    }

    /** Title ({@code <key>.title}) and body ({@code <key>.body}) in every supported language. */
    static Map<String, PushKind.Text> load(String key) {
        Map<String, PushKind.Text> texts = new LinkedHashMap<>();
        for (String language : LANGUAGES) {
            Locale locale = Locale.of(language);
            texts.put(language, new PushKind.Text(MESSAGES.getMessage(key + ".title", null, locale),
                    MESSAGES.getMessage(key + ".body", null, locale)));
        }
        return Map.copyOf(texts);
    }
}
