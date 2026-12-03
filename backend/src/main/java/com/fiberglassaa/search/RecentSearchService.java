package com.fiberglassaa.search;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.search.api.AddRecentSearchRequest;
import com.fiberglassaa.search.api.RecentSearchEntry;
import com.fiberglassaa.search.api.RecentSearchKind;
import com.fiberglassaa.search.api.RecentSearchesResponse;
import com.fiberglassaa.search.api.SearchResult;
import com.fiberglassaa.search.api.SearchResultType;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The signed-in user's recent searches: texts they ran and results they opened. A result is shown with its current
 * title and status, and left out once the user may no longer see it.
 */
@Service
class RecentSearchService {

    static final int KEPT = 20;
    static final int SHOWN = 10;

    private final RecentSearchRepository entries;
    private final SearchResults results;
    private final AccessScope accessScope;
    private final Clock clock;

    RecentSearchService(RecentSearchRepository entries, SearchResults results, AccessScope accessScope, Clock clock) {
        this.entries = entries;
        this.results = results;
        this.accessScope = accessScope;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public RecentSearchesResponse list() {
        List<RecentSearch> newest = entries.findNewest(accessScope.currentUserId(), PageRequest.of(0, KEPT));
        Map<SearchResultType, Set<UUID>> wanted = new EnumMap<>(SearchResultType.class);
        for (RecentSearch entry : newest) {
            if (entry.getKind() == RecentSearchKind.RESULT) {
                wanted.computeIfAbsent(Objects.requireNonNull(entry.getResultType()), type -> new HashSet<>())
                        .add(Objects.requireNonNull(entry.getResultId()));
            }
        }
        Map<SearchResultType, Map<UUID, SearchResult>> current = wanted.isEmpty() ? Map.of() : results.resolve(wanted);
        List<RecentSearchEntry> shown = new ArrayList<>();
        for (RecentSearch entry : newest) {
            if (shown.size() == SHOWN) {
                break;
            }
            if (entry.getKind() == RecentSearchKind.QUERY) {
                shown.add(new RecentSearchEntry(entry.getId(), RecentSearchKind.QUERY, entry.getQuery(), null,
                        entry.getUsedAt()));
                continue;
            }
            SearchResult result = current.getOrDefault(entry.getResultType(), Map.of()).get(entry.getResultId());
            if (result != null) {
                shown.add(new RecentSearchEntry(entry.getId(), RecentSearchKind.RESULT, null, result,
                        entry.getUsedAt()));
            }
        }
        return new RecentSearchesResponse(shown);
    }

    /** Adds the entry, or moves the same search or result to the top. A result must be one the caller may see. */
    @Transactional
    public RecentSearchEntry add(AddRecentSearchRequest request) {
        UUID userId = accessScope.currentUserId();
        Instant now = clock.instant();
        String query = request.query() == null ? null : request.query().strip();
        boolean hasQuery = query != null && !query.isEmpty();
        boolean hasResult = request.resultType() != null || request.resultId() != null;
        if (hasQuery && hasResult) {
            throw ApiException.invalidField(request.resultType() != null ? "resultType" : "resultId",
                    FieldErrorCode.NOT_ALLOWED);
        }
        RecentSearchEntry added;
        if (hasQuery) {
            entries.upsertQuery(userId, query, now);
            RecentSearch entry = entries.findQuery(userId, query).orElseThrow();
            added = new RecentSearchEntry(entry.getId(), RecentSearchKind.QUERY, entry.getQuery(), null,
                    entry.getUsedAt());
        } else {
            SearchResultType type = required(request.resultType(), "resultType", hasResult);
            UUID resultId = required(request.resultId(), "resultId", true);
            SearchResult result = results.resolve(Map.of(type, Set.of(resultId))).getOrDefault(type, Map.of())
                    .get(resultId);
            if (result == null) {
                throw ApiException.notFound("Result not found.");
            }
            entries.upsertResult(userId, type.name(), resultId, now);
            RecentSearch entry = entries.findResult(userId, type, resultId).orElseThrow();
            added = new RecentSearchEntry(entry.getId(), RecentSearchKind.RESULT, null, result, entry.getUsedAt());
        }
        entries.trim(userId, KEPT);
        return added;
    }

    @Transactional
    public void delete(UUID entryId) {
        if (entries.deleteOwn(entryId, accessScope.currentUserId()) == 0) {
            throw ApiException.notFound("Recent search not found.");
        }
    }

    @Transactional
    public void clear() {
        entries.deleteAllOf(accessScope.currentUserId());
    }

    /** A missing part of a result reference; with neither part nor a query, the query is what is missing. */
    private static <T> T required(@Nullable T value, String field, boolean resultStarted) {
        if (value == null) {
            throw ApiException.invalidField(resultStarted ? field : "query", FieldErrorCode.REQUIRED);
        }
        return value;
    }
}
