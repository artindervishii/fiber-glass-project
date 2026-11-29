package com.fiberglassaa.scheduling;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface WorkScheduleRepository extends JpaRepository<WorkSchedule, UUID> {

    @EntityGraph(attributePaths = "minutesByIsoDay")
    @Query("select s from WorkSchedule s order by s.name")
    List<WorkSchedule> findAllWithDays();

    boolean existsByNameIgnoreCase(String name);
}
