package com.fiberglassaa.notifications;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

interface PushOutboxRepository extends JpaRepository<PushOutboxItem, UUID> {

    /** Due pushes, locked; rows another dispatcher holds are skipped. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "-2"))
    @Query("select p from PushOutboxItem p where p.nextAttemptAt <= :now order by p.nextAttemptAt")
    List<PushOutboxItem> lockDue(@Param("now") Instant now, Pageable pageable);

    List<PushOutboxItem> findByEmployeeId(UUID employeeId);
}
