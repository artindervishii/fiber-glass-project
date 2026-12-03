package com.fiberglassaa.weekreview;

import com.fiberglassaa.weekreview.api.WeekReviewStatus;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface WeekReviewRepository extends JpaRepository<WeekReview, UUID> {

    Optional<WeekReview> findByEmployeeIdAndWeekStart(UUID employeeId, LocalDate weekStart);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from WeekReview r where r.employeeId = :employeeId and r.weekStart = :weekStart")
    Optional<WeekReview> findForUpdate(@Param("employeeId") UUID employeeId, @Param("weekStart") LocalDate weekStart);

    List<WeekReview> findByWeekStartAndEmployeeIdIn(LocalDate weekStart, Collection<UUID> employeeIds);

    @Query("select r.employeeId from WeekReview r where r.weekStart = :weekStart and r.status = :status")
    List<UUID> findEmployeeIds(@Param("weekStart") LocalDate weekStart, @Param("status") WeekReviewStatus status);

    @Query("select r.employeeId from WeekReview r where r.weekStart = :weekStart")
    List<UUID> findReviewedEmployeeIds(@Param("weekStart") LocalDate weekStart);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select r from WeekReview r
            where r.employeeId = :employeeId and r.weekStart in :weekStarts and r.status = :status""")
    List<WeekReview> findForUpdate(@Param("employeeId") UUID employeeId,
                                   @Param("weekStarts") Collection<LocalDate> weekStarts,
                                   @Param("status") WeekReviewStatus status);
}
