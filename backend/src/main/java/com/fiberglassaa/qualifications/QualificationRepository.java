package com.fiberglassaa.qualifications;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface QualificationRepository extends JpaRepository<Qualification, UUID> {

    List<Qualification> findByEmployeeId(UUID employeeId);

    List<Qualification> findByEmployeeIdIn(Collection<UUID> employeeIds);

    boolean existsByTypeId(UUID typeId);

    @Query("select distinct q.typeId from Qualification q")
    List<UUID> findTypeIdsInUse();
}
