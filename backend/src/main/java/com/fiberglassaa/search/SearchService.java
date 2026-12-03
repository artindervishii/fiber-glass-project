package com.fiberglassaa.search;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.search.api.SearchGroup;
import com.fiberglassaa.search.api.SearchResponse;
import com.fiberglassaa.search.api.SearchResultType;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The dashboard's global search across modules, each type with its own list's read rule. */
@Service
class SearchService {

    static final int MIN_LENGTH = 2;
    static final int MAX_LENGTH = 100;
    /** Requests are found by their employee among at most this many name matches. */
    static final int MAX_MATCHING_EMPLOYEES = 500;
    private static final int DEFAULT_LIMIT = 5;
    private static final int MAX_LIMIT = 20;

    private final SearchResults results;

    SearchService(SearchResults results) {
        this.results = results;
    }

    @Transactional(readOnly = true)
    public SearchResponse search(String q, @Nullable List<SearchResultType> types, @Nullable Integer limit,
                                 boolean includeArchived) {
        String query = q.strip();
        String term = cleaned(query);
        if (term.length() < MIN_LENGTH) {
            throw ApiException.invalidField("q", FieldErrorCode.TOO_SHORT);
        }
        if (query.length() > MAX_LENGTH) {
            throw ApiException.invalidField("q", FieldErrorCode.TOO_LONG);
        }
        int perType = limit == null ? DEFAULT_LIMIT : limit;
        if (perType < 1) {
            throw ApiException.invalidField("limit", FieldErrorCode.TOO_SMALL);
        }
        if (perType > MAX_LIMIT) {
            throw ApiException.invalidField("limit", FieldErrorCode.TOO_LARGE);
        }
        Set<SearchResultType> wanted = types == null || types.isEmpty() ? EnumSet.allOf(SearchResultType.class)
                : EnumSet.copyOf(types);
        List<SearchGroup> groups = new ArrayList<>();
        for (SearchResultType type : wanted) {
            SearchResults.Group group = results.search(type, term, perType, includeArchived);
            if (group.total() > 0) {
                groups.add(new SearchGroup(type, group.total(), group.items()));
            }
        }
        return new SearchResponse(query, groups);
    }

    /** Lower case without the characters LIKE treats specially, so the text only ever matches literally. */
    static String cleaned(String text) {
        return text.toLowerCase(Locale.ROOT).replace("%", "").replace("_", "").replace("\\", "").strip();
    }
}
