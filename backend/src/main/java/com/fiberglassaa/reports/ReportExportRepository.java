package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.reports.api.ReportKey;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Exports and their status changes; each change applies only from the expected status, so workers never race. */
interface ReportExportRepository extends JpaRepository<ReportExport, UUID> {

    Page<ReportExport> findByUserId(UUID userId, Pageable pageable);

    Optional<ReportExport> findByIdAndUserId(UUID id, UUID userId);

    /** Pairs of report and the time of the user's newest export of it. */
    @Query("select e.report, max(e.createdAt) from ReportExport e where e.userId = :userId group by e.report")
    List<Object[]> lastExports(@Param("userId") UUID userId);

    /** QUEUED → RUNNING; 1 when this caller claimed the export. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.status = com.fiberglassaa.reports.api.ReportExportStatus.RUNNING,
                e.startedAt = :now
            where e.id = :id and e.status = com.fiberglassaa.reports.api.ReportExportStatus.QUEUED""")
    int claim(@Param("id") UUID id, @Param("now") Instant now);

    /** RUNNING → READY; 0 when the export was deleted or failed meanwhile. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.status = com.fiberglassaa.reports.api.ReportExportStatus.READY,
                e.completedAt = :now, e.fileName = :fileName, e.sizeBytes = :sizeBytes, e.rowCount = :rowCount
            where e.id = :id and e.status = com.fiberglassaa.reports.api.ReportExportStatus.RUNNING""")
    int complete(@Param("id") UUID id, @Param("fileName") String fileName, @Param("sizeBytes") long sizeBytes,
                 @Param("rowCount") long rowCount, @Param("now") Instant now);

    /** QUEUED or RUNNING → FAILED. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.status = com.fiberglassaa.reports.api.ReportExportStatus.FAILED,
                e.completedAt = :now, e.failureCode = :code
            where e.id = :id and e.status in (com.fiberglassaa.reports.api.ReportExportStatus.QUEUED,
                                             com.fiberglassaa.reports.api.ReportExportStatus.RUNNING)""")
    int fail(@Param("id") UUID id, @Param("code") ErrorCode code, @Param("now") Instant now);

    /** Rows written so far of a RUNNING export; 0 when it was cancelled or deleted meanwhile (stop writing). */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.rowsWritten = :rows, e.expectedRows = :expected
            where e.id = :id and e.status = com.fiberglassaa.reports.api.ReportExportStatus.RUNNING""")
    int progress(@Param("id") UUID id, @Param("rows") long rows, @Param("expected") @Nullable Long expected);

    /** QUEUED or RUNNING → CANCELLED; the worker notices at its next page of rows. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.status = com.fiberglassaa.reports.api.ReportExportStatus.CANCELLED,
                e.completedAt = :now
            where e.id = :id and e.status in (com.fiberglassaa.reports.api.ReportExportStatus.QUEUED,
                                             com.fiberglassaa.reports.api.ReportExportStatus.RUNNING)""")
    int cancel(@Param("id") UUID id, @Param("now") Instant now);

    /** The user's history, optionally one report and file names matching {@code search} (a lower-case pattern). */
    @Query("""
            select e from ReportExport e
            where e.userId = :userId and (:report is null or e.report = :report)
              and (:search is null or lower(e.fileName) like :search)""")
    Page<ReportExport> search(@Param("userId") UUID userId, @Param("report") @Nullable ReportKey report,
                              @Param("search") @Nullable String search, Pageable pageable);

    /** READY → EXPIRED once its file is gone. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update ReportExport e set e.status = com.fiberglassaa.reports.api.ReportExportStatus.EXPIRED
            where e.id = :id and e.status = com.fiberglassaa.reports.api.ReportExportStatus.READY""")
    int expire(@Param("id") UUID id);

    @Query("""
            select e.id from ReportExport e
            where e.status = com.fiberglassaa.reports.api.ReportExportStatus.QUEUED and e.createdAt < :before
            order by e.createdAt""")
    List<UUID> findQueuedBefore(@Param("before") Instant before);

    @Query("""
            select e.id from ReportExport e
            where e.status = com.fiberglassaa.reports.api.ReportExportStatus.RUNNING and e.startedAt < :before""")
    List<UUID> findRunningSince(@Param("before") Instant before);

    @Query("""
            select e from ReportExport e
            where e.status = com.fiberglassaa.reports.api.ReportExportStatus.READY and e.expiresAt <= :now""")
    List<ReportExport> findExpired(@Param("now") Instant now);
}
