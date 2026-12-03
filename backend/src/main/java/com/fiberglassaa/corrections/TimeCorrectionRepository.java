package com.fiberglassaa.corrections;

import com.fiberglassaa.corrections.api.CorrectionStatus;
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

interface TimeCorrectionRepository extends JpaRepository<TimeCorrection, UUID> {

    Optional<TimeCorrection> findByIdAndEmployeeId(UUID id, UUID employeeId);

    Page<TimeCorrection> findByEmployeeId(UUID employeeId, Pageable pageable);

    Page<TimeCorrection> findByEmployeeIdAndStatus(UUID employeeId, CorrectionStatus status, Pageable pageable);

    List<TimeCorrection> findByEmployeeIdAndWorkDateBetween(UUID employeeId, LocalDate from, LocalDate to);

    List<TimeCorrection> findByEmployeeIdAndStatus(UUID employeeId, CorrectionStatus status);

    long countByStatusAndEmployeeIdIn(CorrectionStatus status, Collection<UUID> employeeIds);

    boolean existsBySessionIdAndStatus(UUID sessionId, CorrectionStatus status);

    boolean existsByEmployeeIdAndWorkDateAndSessionIdIsNullAndStatus(UUID employeeId, LocalDate workDate,
                                                                    CorrectionStatus status);

    /**
     * Global search: corrections of {@code employeeIds} the caller may read ({@code allowAll} or
     * {@code restrictToIds}), pending first, then newest.
     */
    @Query(value = """
            select c from TimeCorrection c
            where (:allowAll = true or c.employeeId in :restrictToIds) and c.employeeId in :employeeIds
            order by case when c.status = com.fiberglassaa.corrections.api.CorrectionStatus.PENDING then 0 else 1 end,
                     c.submittedAt desc, c.id""",
            countQuery = """
            select count(c) from TimeCorrection c
            where (:allowAll = true or c.employeeId in :restrictToIds) and c.employeeId in :employeeIds""")
    Page<TimeCorrection> rankedSearch(@Param("allowAll") boolean allowAll,
                                      @Param("restrictToIds") Collection<UUID> restrictToIds,
                                      @Param("employeeIds") Collection<UUID> employeeIds, Pageable pageable);

    /** Review queue. {@code allowAll} ignores {@code employeeIds}; {@code excludedEmployeeId} is never listed. */
    @Query("""
            select c from TimeCorrection c
            where (:allowAll = true or c.employeeId in :employeeIds)
              and (:filterByMembers = false or c.employeeId in :memberIds)
              and (:employeeId is null or c.employeeId = :employeeId)
              and (:status is null or c.status = :status)""")
    Page<TimeCorrection> search(@Param("allowAll") boolean allowAll,
                                @Param("employeeIds") Collection<UUID> employeeIds,
                                @Param("filterByMembers") boolean filterByMembers,
                                @Param("memberIds") Collection<UUID> memberIds,
                                @Param("employeeId") UUID employeeId,
                                @Param("status") CorrectionStatus status,
                                Pageable pageable);
}
