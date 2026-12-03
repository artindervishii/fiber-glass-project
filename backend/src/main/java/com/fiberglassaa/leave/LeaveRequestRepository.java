package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface LeaveRequestRepository extends JpaRepository<LeaveRequest, UUID> {

    Optional<LeaveRequest> findByIdAndEmployeeId(UUID id, UUID employeeId);

    /** Leave days of the employee in the range for requests with one of the statuses, in date order. */
    @Query("""
            select new com.fiberglassaa.leave.LeaveDay(d.date, r.type, r.status, d.paid)
            from LeaveRequest r join r.days d
            where r.employeeId = :employeeId and r.status in :statuses and d.date between :from and :to
            order by d.date""")
    List<LeaveDay> findLeaveDays(@Param("employeeId") UUID employeeId,
                                 @Param("statuses") Collection<LeaveRequestStatus> statuses,
                                 @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Leave days of many employees in the range for requests with one of the statuses, by employee and date. */
    @Query("""
            select new com.fiberglassaa.leave.EmployeeLeaveDay(r.employeeId, r.id, d.date, r.type, r.status, d.paid)
            from LeaveRequest r join r.days d
            where r.employeeId in :employeeIds and r.status in :statuses and d.date between :from and :to
            order by r.employeeId, d.date""")
    List<EmployeeLeaveDay> findLeaveDaysOf(@Param("employeeIds") Collection<UUID> employeeIds,
                                           @Param("statuses") Collection<LeaveRequestStatus> statuses,
                                           @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Paid days of one leave type in the range for requests with one of the statuses (balance figures). */
    @Query("""
            select new com.fiberglassaa.leave.LeaveDay(d.date, r.type, r.status, d.paid)
            from LeaveRequest r join r.days d
            where r.employeeId = :employeeId and r.type = :type and d.paid = true and r.status in :statuses
              and d.date between :from and :to
            order by d.date""")
    List<LeaveDay> findPaidDays(@Param("employeeId") UUID employeeId, @Param("type") LeaveType type,
                                @Param("statuses") Collection<LeaveRequestStatus> statuses,
                                @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** {@link #findPaidDays} for many employees at once (balances list). */
    @Query("""
            select new com.fiberglassaa.leave.EmployeeLeaveDay(r.employeeId, r.id, d.date, r.type, r.status, d.paid)
            from LeaveRequest r join r.days d
            where r.employeeId in :employeeIds and r.type = :type and d.paid = true and r.status in :statuses
              and d.date between :from and :to
            order by d.date""")
    List<EmployeeLeaveDay> findPaidDaysOfEmployees(@Param("employeeIds") Collection<UUID> employeeIds,
                                                   @Param("type") LeaveType type,
                                                   @Param("statuses") Collection<LeaveRequestStatus> statuses,
                                                   @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** The employee's requests with one of the statuses that share at least one day with the range. */
    @Query("""
            select r from LeaveRequest r
            where r.employeeId = :employeeId and r.status in :statuses
              and r.startDate <= :to and r.endDate >= :from
            order by r.startDate""")
    List<LeaveRequest> findOverlapping(@Param("employeeId") UUID employeeId,
                                       @Param("statuses") Collection<LeaveRequestStatus> statuses,
                                       @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Own requests; the optional dates are cast so PostgreSQL knows their type when they are null. */
    @Query("""
            select r from LeaveRequest r
            where r.employeeId = :employeeId
              and (:status is null or r.status = :status)
              and (cast(:from as LocalDate) is null or r.endDate >= :from)
              and (cast(:to as LocalDate) is null or r.startDate <= :to)""")
    Page<LeaveRequest> findOwn(@Param("employeeId") UUID employeeId, @Param("status") LeaveRequestStatus status,
                               @Param("from") LocalDate from, @Param("to") LocalDate to, Pageable pageable);

    /**
     * Management list. {@code restrictToIds} limits the result to the caller's scope (ignored when
     * {@code allowAll}); {@code excludedEmployeeId} is never returned.
     */
    @Query("""
            select r from LeaveRequest r
            where (:allowAll = true or r.employeeId in :restrictToIds)
              and r.employeeId <> :excludedEmployeeId
              and (:filterByIds = false or r.employeeId in :employeeIds)
              and (:status is null or r.status = :status)
              and (:type is null or r.type = :type)
              and (cast(:from as LocalDate) is null or r.endDate >= :from)
              and (cast(:to as LocalDate) is null or r.startDate <= :to)""")
    Page<LeaveRequest> search(@Param("allowAll") boolean allowAll,
                              @Param("restrictToIds") Collection<UUID> restrictToIds,
                              @Param("excludedEmployeeId") UUID excludedEmployeeId,
                              @Param("filterByIds") boolean filterByIds,
                              @Param("employeeIds") Collection<UUID> employeeIds,
                              @Param("status") LeaveRequestStatus status,
                              @Param("type") LeaveType type,
                              @Param("from") LocalDate from,
                              @Param("to") LocalDate to,
                              Pageable pageable);

    @Query("select count(r) from LeaveRequest r where r.status = :status and r.employeeId in :employeeIds")
    long countByStatusForEmployees(@Param("status") LeaveRequestStatus status,
                                   @Param("employeeIds") Collection<UUID> employeeIds);

    @Query("select count(r) > 0 from LeaveRequest r join r.documents d where d.documentId in :documentIds")
    boolean anyAttached(@Param("documentIds") Collection<UUID> documentIds);

    /** [document ID, leave request] for each of the documents attached to a request. */
    @Query("select d.documentId, r from LeaveRequest r join r.documents d where d.documentId in :documentIds")
    List<Object[]> findByAttachedDocuments(@Param("documentIds") Collection<UUID> documentIds);

    /**
     * Global search: request number contains the term (lower case, no wildcards) or the request belongs to one of
     * {@code employeeIds}; exact number, then number prefix, then the rest, newest first.
     */
    @Query(value = """
            select r from LeaveRequest r
            where (:allowAll = true or r.employeeId in :restrictToIds)
              and (lower(r.requestNumber) like concat('%', :term, '%') or r.employeeId in :employeeIds)
            order by case when lower(r.requestNumber) = :term then 0
                          when lower(r.requestNumber) like concat(:term, '%') then 1 else 2 end,
                     r.submittedAt desc, r.id""",
            countQuery = """
            select count(r) from LeaveRequest r
            where (:allowAll = true or r.employeeId in :restrictToIds)
              and (lower(r.requestNumber) like concat('%', :term, '%') or r.employeeId in :employeeIds)""")
    Page<LeaveRequest> rankedSearch(@Param("allowAll") boolean allowAll,
                                    @Param("restrictToIds") Collection<UUID> restrictToIds,
                                    @Param("term") String term,
                                    @Param("employeeIds") Collection<UUID> employeeIds,
                                    Pageable pageable);

    List<LeaveRequest> findAllByIdIn(Collection<UUID> ids);
}
