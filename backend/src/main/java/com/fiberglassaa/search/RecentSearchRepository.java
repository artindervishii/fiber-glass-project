package com.fiberglassaa.search;

import com.fiberglassaa.search.api.SearchResultType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface RecentSearchRepository extends JpaRepository<RecentSearch, UUID> {

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            insert into recent_searches (id, user_id, kind, query, used_at)
            values (uuidv7(), :userId, 'QUERY', :query, :now)
            on conflict (user_id, lower(query)) where kind = 'QUERY'
            do update set query = excluded.query, used_at = excluded.used_at""", nativeQuery = true)
    int upsertQuery(@Param("userId") UUID userId, @Param("query") String query, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            insert into recent_searches (id, user_id, kind, result_type, result_id, used_at)
            values (uuidv7(), :userId, 'RESULT', :resultType, :resultId, :now)
            on conflict (user_id, result_type, result_id) where kind = 'RESULT'
            do update set used_at = excluded.used_at""", nativeQuery = true)
    int upsertResult(@Param("userId") UUID userId, @Param("resultType") String resultType,
                     @Param("resultId") UUID resultId, @Param("now") Instant now);

    @Query("""
            select r from RecentSearch r
            where r.userId = :userId and r.kind = com.fiberglassaa.search.api.RecentSearchKind.QUERY
              and lower(r.query) = lower(:query)""")
    Optional<RecentSearch> findQuery(@Param("userId") UUID userId, @Param("query") String query);

    @Query("""
            select r from RecentSearch r
            where r.userId = :userId and r.kind = com.fiberglassaa.search.api.RecentSearchKind.RESULT
              and r.resultType = :resultType and r.resultId = :resultId""")
    Optional<RecentSearch> findResult(@Param("userId") UUID userId, @Param("resultType") SearchResultType resultType,
                                      @Param("resultId") UUID resultId);

    @Query("select r from RecentSearch r where r.userId = :userId order by r.usedAt desc, r.id desc")
    List<RecentSearch> findNewest(@Param("userId") UUID userId, Pageable pageable);

    /** Keeps the user's newest {@code keep} entries. */
    @Modifying
    @Query(value = """
            delete from recent_searches where user_id = :userId and id not in (
                select id from recent_searches where user_id = :userId order by used_at desc, id desc limit :keep)""",
            nativeQuery = true)
    int trim(@Param("userId") UUID userId, @Param("keep") int keep);

    @Modifying
    @Query("delete from RecentSearch r where r.id = :id and r.userId = :userId")
    int deleteOwn(@Param("id") UUID id, @Param("userId") UUID userId);

    @Modifying
    @Query("delete from RecentSearch r where r.userId = :userId")
    int deleteAllOf(@Param("userId") UUID userId);
}
