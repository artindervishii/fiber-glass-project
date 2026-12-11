package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportParameters;
import org.jspecify.annotations.Nullable;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * An export's {@code parameters} column: the report's filters, plus the language the caller asked the file to be
 * written in (absent when they asked for none, and in exports made before the language was kept).
 */
final class StoredParameters {

    private static final String LANGUAGE = "language";

    private StoredParameters() {
    }

    static String write(JsonMapper json, ReportParameters parameters, @Nullable String language) {
        ObjectNode stored = json.valueToTree(parameters);
        if (language != null) {
            stored.put(LANGUAGE, language);
        }
        return json.writeValueAsString(stored);
    }

    /** The filters, without the language. */
    static ReportParameters parameters(JsonMapper json, String stored) {
        JsonNode node = json.readTree(stored);
        if (node instanceof ObjectNode object && object.has(LANGUAGE)) {
            ObjectNode filters = object.deepCopy();
            filters.remove(LANGUAGE);
            return json.treeToValue(filters, ReportParameters.class);
        }
        return json.treeToValue(node, ReportParameters.class);
    }

    /** The language asked for, or null. */
    static @Nullable String language(JsonMapper json, String stored) {
        JsonNode language = json.readTree(stored).path(LANGUAGE);
        return language.isString() ? language.stringValue() : null;
    }
}
