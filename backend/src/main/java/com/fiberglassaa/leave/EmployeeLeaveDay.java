package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.UUID;

/**
 * One working day covered by a pending or approved leave request, with the employee and the request (calendar
 * views over many employees).
 */
public record EmployeeLeaveDay(UUID employeeId, UUID leaveRequestId, LocalDate date, LeaveType type,
                               LeaveRequestStatus status, boolean paid) {
}
