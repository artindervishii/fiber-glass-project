package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;

public record LeaveInfo(LeaveType type, LeaveRequestStatus status) {
}
