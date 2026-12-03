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

    /** Global search: name or city contains the term; name prefix first, active sites before inactive ones. */
    @Query(value = """
            select j from JobSite j
            where lower(j.name) like concat('%', :term, '%') or lower(j.city) like concat('%', :term, '%')
            order by case when lower(j.name) = :term then 0 when lower(j.name) like concat(:term, '%') then 1 else 2 end,
                     case when j.active = true then 0 else 1 end, j.name, j.id""",
            countQuery = """
            select count(j) from JobSite j
            where lower(j.name) like concat('%', :term, '%') or lower(j.city) like concat('%', :term, '%')""")
    Page<JobSite> rankedSearch(@Param("term") String term, Pageable pageable);
}
