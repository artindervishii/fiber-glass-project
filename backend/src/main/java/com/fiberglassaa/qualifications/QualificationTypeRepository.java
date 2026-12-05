package com.fiberglassaa.qualifications;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface QualificationTypeRepository extends JpaRepository<QualificationType, UUID> {

    List<QualificationType> findAllByOrderByNameAsc();

    List<QualificationType> findByActiveTrueOrderByNameAsc();

    @Query("select count(t) > 0 from QualificationType t where lower(t.name) = lower(:name) and t.id <> :excludedId")
    boolean nameTaken(@Param("name") String name, @Param("excludedId") UUID excludedId);
}
