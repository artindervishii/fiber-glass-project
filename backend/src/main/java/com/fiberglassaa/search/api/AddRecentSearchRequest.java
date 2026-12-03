package com.fiberglassaa.search.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "Either a search text (query) or an opened result (resultType + resultId). Repeating an entry "
        + "moves it to the top.")
public record AddRecentSearchRequest(
        @Schema(example = "krasn") @Nullable @Size(min = 1, max = 100) String query,
        @Nullable SearchResultType resultType,
        @Nullable UUID resultId) {
}
