package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/**
 * Recorded attendance of an employee changed for some work days: device events arrived (on time or late) or a
 * supervisor resolved an event that needed review. Work days are in the employee's time zone.
 */
public record AttendanceDaysChanged(UUID employeeId, Set<LocalDate> workDates) {

    public AttendanceDaysChanged {
        workDates = Set.copyOf(workDates);
    }
}
