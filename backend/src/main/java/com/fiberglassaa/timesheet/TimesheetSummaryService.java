package com.fiberglassaa.timesheet;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.identity.EmployeeQuery;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.timesheet.TimesheetCalculator.PeriodChecks;
import com.fiberglassaa.timesheet.TimesheetCalculator.Totals;
import com.fiberglassaa.timesheet.TimesheetService.PeriodSummary;
import com.fiberglassaa.timesheet.api.DayStatusCounts;
import com.fiberglassaa.timesheet.api.TimesheetSummaryRow;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hours of many employees for one period (dashboard list, timesheet export). Needs timesheets.read with TEAM or
 * ALL scope; the rows are computed by {@link TimesheetService} exactly as the single-employee views do.
 */
@Service
@Transactional(readOnly = true)
public class TimesheetSummaryService {

    /** Longest period one request may cover (a quarter). */
    public static final int MAX_PERIOD_DAYS = 92;

    private final AccessScope accessScope;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final TimesheetService timesheets;

    TimesheetSummaryService(AccessScope accessScope, EmployeeDirectory employees, TeamDirectory teams,
                            TimesheetService timesheets) {
        this.accessScope = accessScope;
        this.employees = employees;
        this.teams = teams;
        this.timesheets = timesheets;
    }

    public PageResponse<TimesheetSummaryRow> summary(TimesheetSummaryFilter filter, Pageable pageable) {
        return PageResponse.of(page(filter, pageable));
    }

    /**
     * One page of rows. FORBIDDEN without timesheets.read.team/all or when {@code employeeId} is outside the
     * caller's scope; a team outside the scope yields an empty page.
     */
    public Page<TimesheetSummaryRow> page(TimesheetSummaryFilter filter, Pageable pageable) {
        Page<EmployeeInfo> page = employees(filter, pageable);
        if (page.isEmpty()) {
            return new PageImpl<>(List.of(), page.getPageable(), page.getTotalElements());
        }
        Map<UUID, PeriodSummary> figures = timesheets.periodSummaries(page.getContent(), filter.from(), filter.to());
        Map<UUID, IdName> teamsOf = teams.teamsOf(figures.keySet());
        return page.map(employee -> row(employee.toRef(), teamsOf.get(employee.id()), figures.get(employee.id())));
    }

    /**
     * The employees the summary lists for the filter (same checks as {@link #page}), e.g. for exports that show
     * other figures of the same people.
     */
    public Page<EmployeeInfo> employees(TimesheetSummaryFilter filter, Pageable pageable) {
        requirePeriod(filter);
        return employees.search(query(filter), pageable);
    }

    private EmployeeQuery query(TimesheetSummaryFilter filter) {
        Scope scope = accessScope.scopeOf(ScopedPermission.TIMESHEETS_READ).orElse(Scope.SELF);
        if (scope == Scope.SELF) {
            throw ApiException.forbidden();
        }
        EmployeeFilter visible = accessScope.filterFor(ScopedPermission.TIMESHEETS_READ);
        Set<UUID> only = null;
        if (filter.teamId() != null) {
            only = new HashSet<>(teams.membersOf(List.of(filter.teamId())));
        }
        if (filter.employeeId() != null) {
            accessScope.require(ScopedPermission.TIMESHEETS_READ, filter.employeeId());
            only = only == null || only.contains(filter.employeeId()) ? Set.of(filter.employeeId()) : Set.of();
        }
        return new EmployeeQuery(visible, only, filter.active(), filter.search(), filter.from(), filter.to());
    }

    static TimesheetSummaryRow row(EmployeeRef employee, @Nullable IdName team, PeriodSummary figures) {
        Totals totals = figures.totals();
        PeriodChecks checks = figures.checks();
        return new TimesheetSummaryRow(employee, team, totals.targetMinutes(), totals.workedMinutes(),
                totals.creditedMinutes(), totals.breakMinutes(), totals.overtimeMinutes(), totals.remainingMinutes(),
                checks.missingMinutes(), totals.workingDays(), totals.workedDays(), checks.openIssueDays(),
                new DayStatusCounts(checks.missingClockOutDays(), checks.correctionPendingDays(),
                        checks.needsReviewDays(), checks.incompleteDays()));
    }

    /** 400 with fieldErrors[to] when the period is reversed (INVALID) or longer than allowed (TOO_LARGE). */
    static void requirePeriod(TimesheetSummaryFilter filter) {
        if (filter.to().isBefore(filter.from())) {
            throw ApiException.invalidField("to", FieldErrorCode.INVALID);
        }
        if (ChronoUnit.DAYS.between(filter.from(), filter.to()) + 1 > MAX_PERIOD_DAYS) {
            throw ApiException.invalidField("to", FieldErrorCode.TOO_LARGE);
        }
    }
}
