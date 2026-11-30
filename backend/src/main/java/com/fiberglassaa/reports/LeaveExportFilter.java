package com.fiberglassaa.reports;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** The filters of GET /leave-requests, for the leave export. */
record LeaveExportFilter(@Nullable LeaveRequestStatus status, @Nullable LeaveType type, @Nullable UUID employeeId,
                         @Nullable UUID teamId, @Nullable LocalDate from, @Nullable LocalDate to) {
}
