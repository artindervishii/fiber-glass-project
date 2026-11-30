package com.fiberglassaa.notifications;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Optional<Notification> findByIdAndEmployeeId(UUID id, UUID employeeId);

    Page<Notification> findByEmployeeId(UUID employeeId, Pageable pageable);

    Page<Notification> findByEmployeeIdAndReadAtIsNull(UUID employeeId, Pageable pageable);

    long countByEmployeeIdAndReadAtIsNull(UUID employeeId);

    boolean existsByEmployeeIdAndSourceKey(UUID employeeId, String sourceKey);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Notification n set n.readAt = :now where n.employeeId = :employeeId and n.readAt is null")
    int markAllRead(@Param("employeeId") UUID employeeId, @Param("now") Instant now);
}
