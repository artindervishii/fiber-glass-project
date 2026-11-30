package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.UUID;

@Schema(description = "A working day covered by a pending or approved leave request. Weekends and public holidays "
        + "inside a request are not leave days.")
public record LeaveCalendarDay(
        LocalDate date,
        UUID leaveRequestId,
        LeaveType type,
        @Schema(description = "PENDING or APPROVED.") LeaveRequestStatus status,
        @Schema(description = "False for unpaid leave and annual days taken as unpaid.") boolean paid) {
}
