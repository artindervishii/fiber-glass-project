package com.fiberglassaa.timesheet;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Leave days for the timesheet, provided by the leave module: approved and pending requests,
 * working days only.
 */
public interface LeaveDayLookup {

    List<LeaveEntry> leaveDays(UUID employeeId, LocalDate from, LocalDate to);
}
