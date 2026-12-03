package com.fiberglassaa.search.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Global search results grouped by type. Groups without hits are left out; an empty list is "
        + "\"No results\".")
public record SearchResponse(
        @Schema(example = "krasn") String query,
        List<SearchGroup> groups) {
}
