package com.fiberglassaa.organization;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface JobSiteRepository extends JpaRepository<JobSite, UUID> {

    List<JobSite> findAllByIdIn(Collection<UUID> ids);

    long countByProjectId(UUID projectId);

    @Query("select j.projectId, count(j) from JobSite j where j.projectId in :projectIds group by j.projectId")
    List<Object[]> countByProjectIds(@Param("projectIds") Collection<UUID> projectIds);

    boolean existsByProjectIdAndNameIgnoreCase(UUID projectId, String name);

    @Query("""
            select j from JobSite j
            where (:projectId is null or j.projectId = :projectId) and (:active is null or j.active = :active)""")
    Page<JobSite> search(@Param("projectId") UUID projectId, @Param("active") Boolean active, Pageable pageable);
}
