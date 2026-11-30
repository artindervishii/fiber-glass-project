package com.fiberglassaa.scheduling;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PublicHolidayRepository extends JpaRepository<PublicHoliday, UUID> {

    List<PublicHoliday> findByRegionAndDateBetweenOrderByDate(String region, LocalDate from, LocalDate to);

    boolean existsByRegionAndDate(String region, LocalDate date);
}
