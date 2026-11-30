package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface AttendanceEventRepository extends JpaRepository<AttendanceEvent, UUID> {

    List<AttendanceEvent> findByEmployeeIdAndClientEventIdIn(UUID employeeId, Collection<UUID> clientEventIds);

    /** Every event of the employee from {@code from} on (effective time), in time order. */
    @Query("""
            select e from AttendanceEvent e
            where e.employeeId = :employeeId and e.effectiveAt >= :from
            order by e.effectiveAt, e.receivedAt, e.id""")
    List<AttendanceEvent> findWindow(@Param("employeeId") UUID employeeId, @Param("from") Instant from);

    List<AttendanceEvent> findAllByIdIn(Collection<UUID> ids);

    long countByStatusAndEmployeeIdIn(AttendanceEventStatus status, Collection<UUID> employeeIds);

    /**
     * Management list. {@code allowAll} ignores {@code employeeIds}; {@code employeeId} narrows to one employee
     * when not null.
     */
    @Query("""
            select e from AttendanceEvent e
            where (:allowAll = true or e.employeeId in :employeeIds)
              and (:employeeId is null or e.employeeId = :employeeId)
              and (:status is null or e.status = :status)""")
    Page<AttendanceEvent> search(@Param("allowAll") boolean allowAll,
                                 @Param("employeeIds") Collection<UUID> employeeIds,
                                 @Param("employeeId") UUID employeeId,
                                 @Param("status") AttendanceEventStatus status,
                                 Pageable pageable);
}
