package com.fiberglassaa.audit;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditEventRepository extends JpaRepository<AuditEvent, UUID> {

    @Query("""
            select e from AuditEvent e
            where (:entityType is null or e.entityType = :entityType)
              and (:entityId is null or e.entityId = :entityId)
              and (:actorUserId is null or e.actorUserId = :actorUserId)
              and (:subjectEmployeeId is null or e.subjectEmployeeId = :subjectEmployeeId)
              and (cast(:fromInstant as Instant) is null or e.occurredAt >= :fromInstant)
              and (cast(:toInstant as Instant) is null or e.occurredAt < :toInstant)""")
    Page<AuditEvent> search(@Param("entityType") String entityType, @Param("entityId") UUID entityId,
                            @Param("actorUserId") UUID actorUserId,
                            @Param("subjectEmployeeId") UUID subjectEmployeeId,
                            @Param("fromInstant") Instant from, @Param("toInstant") Instant to, Pageable pageable);

    /** Entries about one employee, optionally without those of one entity type. */
    @Query("""
            select e from AuditEvent e
            where e.subjectEmployeeId = :employeeId
              and (:hiddenEntityType is null or e.entityType <> :hiddenEntityType)
              and (cast(:fromInstant as Instant) is null or e.occurredAt >= :fromInstant)
              and (cast(:toInstant as Instant) is null or e.occurredAt < :toInstant)""")
    Page<AuditEvent> findActivity(@Param("employeeId") UUID employeeId,
                                  @Param("hiddenEntityType") String hiddenEntityType,
                                  @Param("fromInstant") Instant from, @Param("toInstant") Instant to,
                                  Pageable pageable);
}
