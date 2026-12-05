package com.fiberglassaa.sitereports;

import com.fiberglassaa.sitereports.api.SiteReportStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface SiteReportRepository extends JpaRepository<SiteReport, UUID> {

    Optional<SiteReport> findByJobSiteIdAndReportDate(UUID jobSiteId, LocalDate reportDate);

    /** Locks the report (photo uploads count against a limit). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from SiteReport r where r.id = :id")
    Optional<SiteReport> findForUpdate(@Param("id") UUID id);

    /**
     * Reports matching the filters. {@code allSites} false limits them to {@code jobSiteIds} (never empty: pass a
     * placeholder) or to reports written by {@code authorId}; {@code textPattern} matches the texts, and
     * {@code matchingSiteIds} are job sites whose name matched the same search. The optional dates are cast in
     * their null check: PgJDBC sends a bound date without a type, and PostgreSQL can't type a bare "? is null".
     */
    @Query("""
            select r from SiteReport r
            where (:allSites = true or r.jobSiteId in :jobSiteIds or r.authorEmployeeId = :authorId)
              and (:projectId is null or r.projectId = :projectId)
              and (:jobSiteId is null or r.jobSiteId = :jobSiteId)
              and (cast(:from as LocalDate) is null or r.reportDate >= :from)
              and (cast(:to as LocalDate) is null or r.reportDate <= :to)
              and (:status is null or r.status = :status)
              and (:hasObstructions is null or (:hasObstructions = true and r.obstructions is not null)
                   or (:hasObstructions = false and r.obstructions is null))
              and (:hasIncidents is null or (:hasIncidents = true and r.incidents is not null)
                   or (:hasIncidents = false and r.incidents is null))
              and (:textPattern is null or lower(r.workPerformed) like :textPattern
                   or lower(r.obstructions) like :textPattern or lower(r.incidents) like :textPattern
                   or lower(r.notes) like :textPattern or r.jobSiteId in :matchingSiteIds)""")
    Page<SiteReport> search(@Param("allSites") boolean allSites, @Param("jobSiteIds") Collection<UUID> jobSiteIds,
                            @Param("authorId") UUID authorId, @Param("projectId") @Nullable UUID projectId,
                            @Param("jobSiteId") @Nullable UUID jobSiteId, @Param("from") @Nullable LocalDate from,
                            @Param("to") @Nullable LocalDate to, @Param("status") @Nullable SiteReportStatus status,
                            @Param("hasObstructions") @Nullable Boolean hasObstructions,
                            @Param("hasIncidents") @Nullable Boolean hasIncidents,
                            @Param("textPattern") @Nullable String textPattern,
                            @Param("matchingSiteIds") Collection<UUID> matchingSiteIds, Pageable pageable);

    List<SiteReport> findByReportDateBetween(LocalDate from, LocalDate to);

    List<SiteReport> findByReportDateAndStatus(LocalDate reportDate, SiteReportStatus status);

    long countByStatusAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(SiteReportStatus status, Instant from,
                                                                          Instant to);

    /** Activities used on the project's reports, the most used first (spelling of the latest use). */
    @Query(value = """
            select (array_agg(q.activity order by r.updated_at desc))[1] as activity
            from site_report_quantities q join site_reports r on r.id = q.report_id
            where r.project_id = :projectId
            group by lower(btrim(q.activity))
            order by count(*) desc, max(r.updated_at) desc
            limit 20""", nativeQuery = true)
    List<String> findActivities(@Param("projectId") UUID projectId);
}
