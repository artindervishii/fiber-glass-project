package com.fiberglassaa.timesheet;

import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;

/**
 * One working day covered by an approved or pending leave request, as the calculator sees it (from
 * {@code leave.LeaveCalendarService}). Paid leave is credited at the day's target once approved; unpaid
 * leave is not credited.
 */
public record LeaveEntry(LocalDate date, LeaveType type, LeaveRequestStatus status, boolean paid) {
}
