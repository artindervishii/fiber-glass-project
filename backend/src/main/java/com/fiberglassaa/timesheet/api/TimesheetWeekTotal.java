package com.fiberglassaa.timesheet.api;

import java.time.LocalDate;

public record TimesheetWeekTotal(int isoYear, int isoWeek, LocalDate startDate, LocalDate endDate,
                                 int workedMinutes, int creditedMinutes, int targetMinutes) {
}
