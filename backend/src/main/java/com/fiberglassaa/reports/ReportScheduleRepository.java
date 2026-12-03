package com.fiberglassaa.reports;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface ReportScheduleRepository extends JpaRepository<ReportSchedule, UUID> {

    Optional<ReportSchedule> findByIdAndUserId(UUID id, UUID userId);

    Page<ReportSchedule> findByUserId(UUID userId, Pageable pageable);

    /** Active schedules due at {@code now}, locked; schedules another server is running are skipped. */
    @Query(value = """
            select * from report_schedules
            where active and next_run_at <= :now
            order by next_run_at
            limit :limit
            for update skip locked""", nativeQuery = true)
    List<ReportSchedule> lockDue(@Param("now") Instant now, @Param("limit") int limit);

    @Query("""
            select count(s) > 0 from ReportSchedule s
            where s.userId = :userId and lower(s.name) = lower(:name) and (:exceptId is null or s.id <> :exceptId)""")
    boolean nameTaken(@Param("userId") UUID userId, @Param("name") String name,
                      @Param("exceptId") @Nullable UUID exceptId);
}
