package com.fiberglassaa.common.api;

import java.util.Locale;
import org.jspecify.annotations.Nullable;

/** Helpers for free-text search parameters. */
public final class Search {

    private Search() {
    }

    /** {@code %term%} in lower case for a JPQL {@code like}, or null when there is nothing to search. */
    public static @Nullable String containsPattern(@Nullable String term) {
        if (term == null || term.isBlank()) {
            return null;
        }
        String cleaned = term.strip().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "");
        return cleaned.isEmpty() ? null : "%" + cleaned + "%";
    }
}
