package com.fiberglassaa.sitereports;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface SiteReportPhotoRepository extends JpaRepository<SiteReportPhoto, UUID> {

    List<SiteReportPhoto> findByReportIdOrderByUploadedAt(UUID reportId);

    Optional<SiteReportPhoto> findByIdAndReportId(UUID id, UUID reportId);

    long countByReportId(UUID reportId);

    /** Rows of [report ID, photo count]. */
    @Query("select p.reportId, count(p) from SiteReportPhoto p where p.reportId in :reportIds group by p.reportId")
    List<Object[]> countByReports(@Param("reportIds") Collection<UUID> reportIds);
}
