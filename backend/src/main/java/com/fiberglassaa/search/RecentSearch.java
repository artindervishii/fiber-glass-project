package com.fiberglassaa.search;

import com.fiberglassaa.search.api.RecentSearchKind;
import com.fiberglassaa.search.api.SearchResultType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** One entry of a user's recent searches. Written with native upserts by {@link RecentSearchRepository}. */
@Entity
@Table(name = "recent_searches")
public class RecentSearch {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private RecentSearchKind kind;

    @Column(length = 100)
    private @Nullable String query;

    @Enumerated(EnumType.STRING)
    @Column(name = "result_type", length = 20)
    private @Nullable SearchResultType resultType;

    @Column(name = "result_id")
    private @Nullable UUID resultId;

    @Column(name = "used_at", nullable = false)
    private Instant usedAt;

    protected RecentSearch() {
    }

    public UUID getId() {
        return id;
    }

    public RecentSearchKind getKind() {
        return kind;
    }

    public @Nullable String getQuery() {
        return query;
    }

    public @Nullable SearchResultType getResultType() {
        return resultType;
    }

    public @Nullable UUID getResultId() {
        return resultId;
    }

    public Instant getUsedAt() {
        return usedAt;
    }
}
