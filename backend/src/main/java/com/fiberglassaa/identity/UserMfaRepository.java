package com.fiberglassaa.identity;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface UserMfaRepository extends JpaRepository<UserMfa, UUID> {

    /** Locks the row so one code cannot be accepted twice by concurrent requests. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from UserMfa m where m.userId = :userId")
    Optional<UserMfa> findForUpdate(@Param("userId") UUID userId);

    @Query("select m.userId from UserMfa m where m.userId in :userIds and m.enabledAt is not null")
    List<UUID> findEnabledUserIds(@Param("userIds") Collection<UUID> userIds);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from UserMfa m where m.userId = :userId")
    int deleteByUser(@Param("userId") UUID userId);
}
