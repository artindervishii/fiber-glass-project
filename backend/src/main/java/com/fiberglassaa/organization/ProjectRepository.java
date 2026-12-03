package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.ProjectStatus;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

    boolean existsByCodeIgnoreCase(String code);

    List<Project> findAllByIdIn(Collection<UUID> ids);

    @Query("""
            select p from Project p
            where (:status is null or p.status = :status)
              and (:search is null or lower(p.name) like :search or lower(p.code) like :search)""")
    Page<Project> search(@Param("status") ProjectStatus status, @Param("search") String search, Pageable pageable);

    /** Global search: code or name contains the term; exact code, then code or name prefix, then the rest. */
    @Query(value = """
            select p from Project p
            where lower(p.code) like concat('%', :term, '%') or lower(p.name) like concat('%', :term, '%')
            order by case when lower(p.code) = :term then 0
                          when lower(p.code) like concat(:term, '%') or lower(p.name) like concat(:term, '%') then 1
                          else 2 end,
                     p.name, p.id""",
            countQuery = """
            select count(p) from Project p
            where lower(p.code) like concat('%', :term, '%') or lower(p.name) like concat('%', :term, '%')""")
    Page<Project> rankedSearch(@Param("term") String term, Pageable pageable);
}
