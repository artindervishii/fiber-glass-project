package com.fiberglassaa.leave;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface LeaveBalanceRepository extends JpaRepository<LeaveBalance, UUID> {

    Optional<LeaveBalance> findByEmployeeIdAndYear(UUID employeeId, int year);

    List<LeaveBalance> findAllByEmployeeIdAndYearBetween(UUID employeeId, int fromYear, int toYear);

    List<LeaveBalance> findAllByEmployeeIdInAndYear(Collection<UUID> employeeIds, int year);
}
