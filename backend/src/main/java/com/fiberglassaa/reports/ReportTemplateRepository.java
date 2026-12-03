package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportKey;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface ReportTemplateRepository extends JpaRepository<ReportTemplate, UUID> {

    Optional<ReportTemplate> findByIdAndUserId(UUID id, UUID userId);

    Page<ReportTemplate> findByUserIdAndReportIn(UUID userId, Collection<ReportKey> reports, Pageable pageable);

    @Query("""
            select count(t) > 0 from ReportTemplate t
            where t.userId = :userId and lower(t.name) = lower(:name) and (:exceptId is null or t.id <> :exceptId)""")
    boolean nameTaken(@Param("userId") UUID userId, @Param("name") String name,
                      @Param("exceptId") @Nullable UUID exceptId);
}
