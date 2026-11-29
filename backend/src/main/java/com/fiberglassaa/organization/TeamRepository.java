package com.fiberglassaa.organization;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TeamRepository extends JpaRepository<Team, UUID> {

    @Query("""
            select distinct m from Team t join t.supervisorIds s join t.memberIds m
            where s = :supervisorId and t.active = true""")
    List<UUID> findMemberIdsSupervisedBy(@Param("supervisorId") UUID supervisorId);

    @Query("""
            select count(t) > 0 from Team t join t.supervisorIds s join t.memberIds m
            where s = :supervisorId and m = :employeeId and t.active = true""")
    boolean isSupervisedBy(@Param("supervisorId") UUID supervisorId, @Param("employeeId") UUID employeeId);
}
