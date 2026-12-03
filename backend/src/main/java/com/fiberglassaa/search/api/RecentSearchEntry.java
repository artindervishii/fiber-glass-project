package com.fiberglassaa.search.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

@Schema(description = "One entry of the caller's recent searches. A RESULT the caller may no longer see is left out.")
public record RecentSearchEntry(
        UUID id,
        RecentSearchKind kind,
        @Schema(description = "QUERY only.", example = "krasn") @Nullable String query,
        @Schema(description = "RESULT only, with current title and status.") @Nullable SearchResult result,
        Instant usedAt) {
}
