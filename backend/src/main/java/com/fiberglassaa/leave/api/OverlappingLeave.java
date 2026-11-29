package com.fiberglassaa.leave.api;

import java.time.LocalDate;
import java.util.UUID;

public record OverlappingLeave(UUID id, LeaveType type, LocalDate startDate, LocalDate endDate, LeaveRequestStatus status) {
}
