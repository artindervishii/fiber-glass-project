package com.fiberglassaa.leave;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface LeaveBalanceAdjustmentRepository extends JpaRepository<LeaveBalanceAdjustment, UUID> {

    List<LeaveBalanceAdjustment> findAllByEmployeeIdAndYearOrderByCreatedAtDesc(UUID employeeId, int year);

    @Query("""
            select new com.fiberglassaa.leave.LeaveAdjustmentSum(a.employeeId, a.year, sum(a.days))
            from LeaveBalanceAdjustment a
            where a.employeeId in :employeeIds and a.year between :fromYear and :toYear
            group by a.employeeId, a.year""")
    List<LeaveAdjustmentSum> sumByYear(@Param("employeeIds") Collection<UUID> employeeIds, @Param("fromYear") int fromYear,
                            @Param("toYear") int toYear);
}
