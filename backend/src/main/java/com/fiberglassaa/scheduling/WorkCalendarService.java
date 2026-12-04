package com.fiberglassaa.scheduling;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Schedules and holidays for other modules: target minutes, working days and public holidays.
 * Ranges are inclusive and limited to 400 days.
 */
@Service
@Transactional(readOnly = true)
public class WorkCalendarService {

    static final int MAX_RANGE_DAYS = 400;

    private final WorkScheduleRepository schedules;
    private final PublicHolidayRepository holidays;
    private final EmployeeDirectory employees;

    public WorkCalendarService(WorkScheduleRepository schedules, PublicHolidayRepository holidays,
                               EmployeeDirectory employees) {
        this.schedules = schedules;
        this.holidays = holidays;
        this.employees = employees;
    }

    public WorkScheduleInfo schedule(UUID scheduleId) {
        return schedules.findById(scheduleId).map(WorkScheduleInfo::of)
                .orElseThrow(() -> ApiException.notFound("Work schedule not found."));
    }

    /** Several schedules in one query; unknown IDs are left out. */
    public Map<UUID, WorkScheduleInfo> schedules(Collection<UUID> scheduleIds) {
        Map<UUID, WorkScheduleInfo> result = new HashMap<>();
        if (!scheduleIds.isEmpty()) {
            schedules.findWithDaysByIdIn(Set.copyOf(scheduleIds))
                    .forEach(schedule -> result.put(schedule.getId(), WorkScheduleInfo.of(schedule)));
        }
        return result;
    }

    public WorkScheduleInfo scheduleOfEmployee(UUID employeeId) {
        return schedule(employees.get(employeeId).workScheduleId());
    }

    /** Target minutes for the employee on the date: schedule minutes, 0 on days off and public holidays. */
    public int targetMinutes(UUID employeeId, LocalDate date) {
        return calendar(employees.get(employeeId), date, date).targetMinutes(date);
    }

    /** Target minutes for every date of the range, in date order. */
    public Map<LocalDate, Integer> targetMinutes(UUID employeeId, LocalDate from, LocalDate to) {
        checkRange(from, to);
        return calendar(employees.get(employeeId), from, to).targetMinutes(from, to);
    }

    /** Working days of the employee in the range, with the reason for each day off (leave calculations). */
    public WorkingDays workingDays(UUID employeeId, LocalDate from, LocalDate to) {
        checkRange(from, to);
        return calendar(employees.get(employeeId), from, to).workingDays(from, to);
    }

    /** The employee's calendar for a range, for repeated questions without more queries. */
    public WorkCalendar calendarOf(UUID employeeId, LocalDate from, LocalDate to) {
        checkRange(from, to);
        return calendar(employees.get(employeeId), from, to);
    }

    /** Public holidays of a region in the range, in date order. */
    public List<Holiday> holidays(String region, LocalDate from, LocalDate to) {
        checkRange(from, to);
        return holidays.findByRegionAndDateBetweenOrderByDate(region, from, to).stream()
                .map(holiday -> new Holiday(holiday.getDate(), holiday.getName()))
                .toList();
    }

    private WorkCalendar calendar(EmployeeInfo employee, LocalDate from, LocalDate to) {
        WorkScheduleInfo schedule = schedule(employee.workScheduleId());
        // Holidays a little past the range so nthWorkingDayAfter works near the end of it.
        Map<LocalDate, String> holidayNames = new LinkedHashMap<>();
        holidays.findByRegionAndDateBetweenOrderByDate(employee.holidayRegion(), from, to.plusDays(31))
                .forEach(holiday -> holidayNames.put(holiday.getDate(), holiday.getName()));
        return new WorkCalendar(schedule.minutesByDay(), holidayNames);
    }

    private static void checkRange(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || ChronoUnit.DAYS.between(from, to) > MAX_RANGE_DAYS) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Invalid date range.");
        }
    }
}
