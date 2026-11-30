package com.fiberglassaa.leave;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;

/**
 * One working day covered by a pending or approved leave request.
 *
 * @param paid false for unpaid leave and for annual days taken as unpaid because the balance was short
 */
public record LeaveDay(LocalDate date, LeaveType type, LeaveRequestStatus status, boolean paid) {
}
