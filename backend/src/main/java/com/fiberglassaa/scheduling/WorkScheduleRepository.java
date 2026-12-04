package com.fiberglassaa.scheduling;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkScheduleRepository extends JpaRepository<WorkSchedule, UUID> {

    @EntityGraph(attributePaths = "minutesByIsoDay")
    @Query("select s from WorkSchedule s order by s.name")
    List<WorkSchedule> findAllWithDays();

    @EntityGraph(attributePaths = "minutesByIsoDay")
    @Query("select s from WorkSchedule s where s.id in :ids")
    List<WorkSchedule> findWithDaysByIdIn(@Param("ids") Collection<UUID> ids);

    boolean existsByNameIgnoreCase(String name);
}
