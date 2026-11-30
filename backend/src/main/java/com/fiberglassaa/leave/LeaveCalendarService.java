package com.fiberglassaa.leave;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Leave days for other modules (timesheets, the Home week strip). No permission checks here: callers
 * check access with {@link com.fiberglassaa.common.security.AccessScope} first.
 */
@Service
@Transactional(readOnly = true)
public class LeaveCalendarService {

    private static final List<LeaveRequestStatus> ACTIVE =
            List.of(LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED);

    private final LeaveRequestRepository requests;

    public LeaveCalendarService(LeaveRequestRepository requests) {
        this.requests = requests;
    }

    /**
     * Working days covered by the employee's pending and approved leave requests in the inclusive range,
     * in date order, at most one per date (requests never overlap). Weekends and public holidays inside a
     * request are not leave days. VALIDATION_FAILED when {@code to} is before {@code from}.
     */
    public List<LeaveDay> leaveDays(UUID employeeId, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Invalid date range.");
        }
        return requests.findLeaveDays(employeeId, ACTIVE, from, to);
    }

    /**
     * Leave days of many employees in one query, keyed by employee (employees without leave in the range are
     * left out), each list in date order. Same days as {@link #leaveDays}. VALIDATION_FAILED when {@code to}
     * is before {@code from}.
     */
    public Map<UUID, List<EmployeeLeaveDay>> leaveDaysOf(Collection<UUID> employeeIds, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Invalid date range.");
        }
        Map<UUID, List<EmployeeLeaveDay>> result = new LinkedHashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        for (EmployeeLeaveDay day : requests.findLeaveDaysOf(Set.copyOf(employeeIds), ACTIVE, from, to)) {
            result.computeIfAbsent(day.employeeId(), id -> new ArrayList<>()).add(day);
        }
        return result;
    }
}
