package com.fiberglassaa.leave;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.leave.api.CalendarHoliday;
import com.fiberglassaa.leave.api.LeaveCalendarDay;
import com.fiberglassaa.leave.api.LeaveCalendarEntry;
import com.fiberglassaa.leave.api.LeaveCalendarResponse;
import com.fiberglassaa.leave.api.RegionHolidays;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.scheduling.WorkCalendarService;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The leave calendar for the dashboard: employees whose leave the caller may read (leave.read.team/all) with
 * their pending and approved leave days, and the public holidays of their regions.
 *
 * <p>Leave types, SICK included, are shown as stored: every row is an employee the caller holds leave.read for,
 * and that permission already shows the type in the leave request list and detail. Certificates and documents
 * are never part of the calendar.
 */
@Service
@Transactional(readOnly = true)
public class LeaveCalendarViewService {

    /** Longest period one request may cover (two months). */
    public static final int MAX_PERIOD_DAYS = 62;

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final LeaveCalendarService leaveCalendar;
    private final WorkCalendarService workCalendar;

    public LeaveCalendarViewService(AccessScope accessScope, EmployeeDirectory employees, TeamDirectory teams,
                                    LeaveCalendarService leaveCalendar, WorkCalendarService workCalendar) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.teams = teams;
        this.leaveCalendar = leaveCalendar;
        this.workCalendar = workCalendar;
    }

    /**
     * FORBIDDEN without leave.read.team/all; a team outside the caller's scope yields an empty page. Only
     * employees employed during the period appear.
     */
    public LeaveCalendarResponse calendar(LocalDate from, LocalDate to, @Nullable UUID teamId, @Nullable String search,
                                          @Nullable Boolean active, Pageable pageable) {
        if (to.isBefore(from)) {
            throw ApiException.invalidField("to", FieldErrorCode.INVALID);
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_PERIOD_DAYS) {
            throw ApiException.invalidField("to", FieldErrorCode.TOO_LARGE);
        }
        Scope scope = accessScope.scopeOf(ScopedPermission.LEAVE_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            throw ApiException.forbidden();
        }
        EmployeeFilter visible = accessScope.filterFor(ScopedPermission.LEAVE_READ);
        Set<UUID> only = teamId == null ? null : new HashSet<>(teams.membersOf(List.of(teamId)));
        Page<EmployeeInfo> page = employees.search(new EmployeeQuery(visible, only, active, search, from, to),
                pageable);

        List<UUID> ids = page.getContent().stream().map(EmployeeInfo::id).toList();
        Map<UUID, List<EmployeeLeaveDay>> leave = leaveCalendar.leaveDaysOf(ids, from, to);
        Map<UUID, IdName> teamsOf = teams.teamsOf(ids);
        List<LeaveCalendarEntry> items = page.getContent().stream()
                .map(employee -> new LeaveCalendarEntry(employee.toRef(), teamsOf.get(employee.id()),
                        employee.holidayRegion(), leave.getOrDefault(employee.id(), List.of()).stream()
                        .map(day -> new LeaveCalendarDay(day.date(), day.leaveRequestId(), day.type(), day.status(),
                                day.paid()))
                        .toList()))
                .toList();

        Set<String> regions = new TreeSet<>();
        page.getContent().forEach(employee -> regions.add(employee.holidayRegion()));
        List<RegionHolidays> holidays = regions.stream()
                .map(region -> new RegionHolidays(region, workCalendar.holidays(region, from, to).stream()
                        .map(holiday -> new CalendarHoliday(holiday.date(), holiday.name()))
                        .toList()))
                .toList();
        return new LeaveCalendarResponse(from, to, items, page.getNumber(), page.getSize(), page.getTotalElements(),
                page.getTotalPages(), holidays);
    }
}
