package com.fiberglassaa.search.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

public record RecentSearchesResponse(@Schema(description = "Newest first, at most 10.") List<RecentSearchEntry> items) {
}
