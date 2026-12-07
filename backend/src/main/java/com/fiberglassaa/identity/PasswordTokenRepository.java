package com.fiberglassaa.identity;

import com.fiberglassaa.identity.api.DeliveryStatus;
import com.fiberglassaa.identity.api.PasswordTokenPurpose;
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

interface PasswordTokenRepository extends JpaRepository<PasswordToken, UUID> {

    /** Locks the link so it cannot be used twice by concurrent requests. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from PasswordToken t where t.tokenHash = :hash")
    Optional<PasswordToken> findByHashForUpdate(@Param("hash") String hash);

    Optional<PasswordToken> findByTokenHash(String tokenHash);

    Optional<PasswordToken> findFirstByUserIdAndPurposeOrderByCreatedAtDesc(UUID userId, PasswordTokenPurpose purpose);

    long countByUserIdAndPurposeAndCreatedAtAfter(UUID userId, PasswordTokenPurpose purpose, Instant after);

    /** The oldest link of a kind created after {@code after}: when it leaves the window, another one is allowed. */
    Optional<PasswordToken> findFirstByUserIdAndPurposeAndCreatedAtAfterOrderByCreatedAtAsc(UUID userId,
                                                                                          PasswordTokenPurpose purpose,
                                                                                          Instant after);

    /** The newest invitation of each of the given accounts (one query for a page of employees). */
    @Query("""
            select t from PasswordToken t
            where t.userId in :userIds and t.purpose = com.fiberglassaa.identity.api.PasswordTokenPurpose.INVITATION
              and t.createdAt = (select max(o.createdAt) from PasswordToken o
                                 where o.userId = t.userId
                                   and o.purpose = com.fiberglassaa.identity.api.PasswordTokenPurpose.INVITATION)""")
    List<PasswordToken> findLatestInvitations(@Param("userIds") Collection<UUID> userIds);

    /** Emails still unsent long after their link was made (e.g. lost in a restart) count as failed. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update PasswordToken t
            set t.deliveryStatus = com.fiberglassaa.identity.api.DeliveryStatus.FAILED, t.deliveryUpdatedAt = :now
            where t.deliveryStatus = com.fiberglassaa.identity.api.DeliveryStatus.PENDING and t.createdAt < :cutoff""")
    int failPendingCreatedBefore(@Param("cutoff") Instant cutoff, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update PasswordToken t set t.revokedAt = :now, t.version = t.version + 1
            where t.userId = :userId and t.usedAt is null and t.revokedAt is null and t.expiresAt > :now""")
    int revokeOpen(@Param("userId") UUID userId, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update PasswordToken t set t.revokedAt = :now, t.version = t.version + 1
            where t.userId = :userId and t.purpose = :purpose and t.usedAt is null and t.revokedAt is null
              and t.expiresAt > :now""")
    int revokeOpen(@Param("userId") UUID userId, @Param("purpose") PasswordTokenPurpose purpose,
                   @Param("now") Instant now);

    /** Delivery is informational and arrives from another thread: no version check, no version bump. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update PasswordToken t set t.deliveryStatus = :status, t.deliveryUpdatedAt = :now where t.id = :id")
    int reportDelivery(@Param("id") UUID id, @Param("status") DeliveryStatus status,
                       @Param("now") Instant now);

    /** Old reset links; invitations stay so the employee page can show what happened to them. */
    @Modifying
    @Query("delete from PasswordToken t where t.purpose = :purpose and t.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("purpose") PasswordTokenPurpose purpose, @Param("cutoff") Instant cutoff);
}
