package com.fiberglassaa.search;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.search.api.AddRecentSearchRequest;
import com.fiberglassaa.search.api.RecentSearchEntry;
import com.fiberglassaa.search.api.RecentSearchesResponse;
import com.fiberglassaa.search.api.SearchResponse;
import com.fiberglassaa.search.api.SearchResultType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/search")
@Tag(name = "Search", description = "Global search of the dashboard, within the caller's scope.")
public class SearchController {

    private final SearchService search;
    private final RecentSearchService recent;

    SearchController(SearchService search, RecentSearchService recent) {
        this.search = search;
        this.recent = recent;
    }

    @GetMapping
    @Operation(summary = "Search employees, teams, projects, job sites and requests",
            description = "Each type only where the caller may read it (the same checks as its list). Best matches "
                    + "first: exact number/code, then names starting with the text, then containing it. Requests "
                    + "match their request number or the employee.")
    public SearchResponse search(
            @Parameter(description = "At least 2 characters.", example = "krasn") @RequestParam String q,
            @Parameter(description = "Only these types; default all.") @RequestParam(required = false) @Nullable List<SearchResultType> types,
            @Parameter(description = "Hits per type, 1–20 (default 5).") @RequestParam(required = false) @Nullable Integer limit,
            @Parameter(description = "Also inactive employees, teams and job sites and archived projects (and their "
                    + "job sites), ranked after all active ones. Default false: they are left out.")
            @RequestParam(defaultValue = "false") boolean includeArchived) {
        return search.search(q, types, limit, includeArchived);
    }

    @GetMapping("/recent")
    @Operation(summary = "My recent searches")
    public RecentSearchesResponse listMyRecentSearches() {
        return recent.list();
    }

    @PostMapping("/recent")
    @Operation(summary = "Remember a search or an opened result")
    public RecentSearchEntry addMyRecentSearch(@Valid @RequestBody AddRecentSearchRequest request) {
        return recent.add(request);
    }

    @DeleteMapping("/recent/{entryId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove one recent search")
    public void deleteMyRecentSearch(@PathVariable UUID entryId) {
        recent.delete(entryId);
    }

    @DeleteMapping("/recent")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Clear my recent searches")
    public void clearMyRecentSearches() {
        recent.clear();
    }
}
