package com.fiberglassaa.timesheet;

import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Filters of the hours summary (and the timesheet export). Employees are those the caller may read hours of,
 * narrowed by team, employee, free text and active flag; only employees employed during the period appear.
 */
public record TimesheetSummaryFilter(LocalDate from, LocalDate to, @Nullable UUID teamId, @Nullable UUID employeeId,
                                     @Nullable String search, @Nullable Boolean active) {
}
