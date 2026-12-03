package com.fiberglassaa.search.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Hits of one type, best first, at most `limit` of them.")
public record SearchGroup(
        SearchResultType type,
        @Schema(description = "All matches of this type in the caller's scope (may exceed items).", example = "12")
        long totalItems,
        List<SearchResult> items) {
}
