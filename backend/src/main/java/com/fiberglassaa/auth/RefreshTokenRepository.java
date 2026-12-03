package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

    /** Locks the row so two concurrent refreshes with the same token cannot both rotate it. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from RefreshToken t where t.tokenHash = :hash")
    Optional<RefreshToken> findByHashForUpdate(@Param("hash") String hash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from RefreshToken t where t.id = :id")
    Optional<RefreshToken> findByIdForUpdate(@Param("id") UUID id);

    Optional<RefreshToken> findByTokenHash(String hash);

    /** The current token of each of the user's sessions (rotation revokes the others). */
    @Query("""
            select t from RefreshToken t
            where t.userId = :userId and t.revokedAt is null and t.expiresAt > :now""")
    List<RefreshToken> findActiveOfUser(@Param("userId") UUID userId, @Param("now") Instant now);

    boolean existsByUserIdAndFamilyId(UUID userId, UUID familyId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokedReason = :reason
            where t.familyId = :familyId and t.revokedAt is null""")
    int revokeFamily(@Param("familyId") UUID familyId, @Param("reason") RevocationReason reason,
                     @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokedReason = :reason
            where t.userId = :userId and t.revokedAt is null and (:keepFamily is null or t.familyId <> :keepFamily)""")
    int revokeAllOfUser(@Param("userId") UUID userId, @Param("keepFamily") UUID keepFamily,
                        @Param("reason") RevocationReason reason, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokedReason = :reason
            where t.userId = :userId and t.clientType = :clientType and t.revokedAt is null""")
    int revokeAllOfUserAndClient(@Param("userId") UUID userId, @Param("clientType") ClientType clientType,
                                 @Param("reason") RevocationReason reason, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revokedReason = :reason
            where t.userId = :userId and t.deviceId = :deviceId and t.revokedAt is null""")
    int revokeDevice(@Param("userId") UUID userId, @Param("deviceId") String deviceId,
                     @Param("reason") RevocationReason reason, @Param("now") Instant now);

    /** [userId, newest issue time] of the given users' tokens of one client type. */
    @Query("""
            select t.userId, max(t.issuedAt) from RefreshToken t
            where t.userId in :userIds and t.clientType = :clientType
            group by t.userId""")
    List<Object[]> lastIssuedByUser(@Param("userIds") Collection<UUID> userIds,
                                    @Param("clientType") ClientType clientType);

    @Modifying
    @Query("delete from RefreshToken t where t.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);
}
