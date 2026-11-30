package com.fiberglassaa.scheduling;

import java.time.LocalDate;
import java.util.List;

/** Working days and days off of a date range (both inclusive, in date order). */
public record WorkingDays(List<LocalDate> workingDays, List<DayOff> daysOff) {

    public WorkingDays {
        workingDays = List.copyOf(workingDays);
        daysOff = List.copyOf(daysOff);
    }

    public int count() {
        return workingDays.size();
    }
}
