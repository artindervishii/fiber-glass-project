package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.EmployeeRef;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Read model of an employee for other modules. {@code timeZone} decides the employee's working days.
 *
 * @param createdOn the day the employee record was created, in the employee's time zone
 */
public record EmployeeInfo(
        UUID id,
        @Nullable UUID userId,
        String employeeNumber,
        String firstName,
        String lastName,
        String displayName,
        @Nullable String email,
        @Nullable String phone,
        @Nullable String jobTitle,
        ZoneId timeZone,
        String holidayRegion,
        UUID workScheduleId,
        boolean active,
        @Nullable LocalDate hiredOn,
        @Nullable LocalDate leftOn,
        LocalDate createdOn) {

    /** The employee's first day: the hire date, or without one the day the record was created. */
    public LocalDate firstDay() {
        return hiredOn != null ? hiredOn : createdOn;
    }

    /**
     * Whether the date lies in the employee's employment, from the first day to the leaving date. Days outside it
     * have no target and are never incomplete.
     */
    public boolean employedOn(LocalDate date) {
        return !date.isBefore(firstDay()) && (leftOn == null || !date.isAfter(leftOn));
    }

    /** The employee's current calendar day in their own time zone. */
    public LocalDate today(Clock clock) {
        return LocalDate.now(clock.withZone(timeZone));
    }

    public EmployeeRef toRef() {
        return new EmployeeRef(id, employeeNumber, displayName);
    }

    static EmployeeInfo of(Employee employee) {
        ZoneId zone = ZoneId.of(employee.getTimeZone());
        return new EmployeeInfo(employee.getId(), employee.getUserId(), employee.getEmployeeNumber(),
                employee.getFirstName(), employee.getLastName(), employee.displayName(), employee.getEmail(),
                employee.getPhone(), employee.getJobTitle(), zone, employee.getHolidayRegion(),
                employee.getWorkScheduleId(), employee.isActive(), employee.getHiredOn(), employee.getLeftOn(),
                LocalDate.ofInstant(employee.getCreatedAt(), zone));
    }
}
