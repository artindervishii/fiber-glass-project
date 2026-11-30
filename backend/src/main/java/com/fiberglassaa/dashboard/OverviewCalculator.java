package com.fiberglassaa.dashboard;

import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.dashboard.api.DashboardAttendance;
import com.fiberglassaa.dashboard.api.DashboardLeave;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** The overview's counts from per-employee facts. Pure: no database, no clock. */
final class OverviewCalculator {

    /** An employee's attendance situation on their own current day. */
    enum LiveState {
        WORKING,
        ON_BREAK,
        /** No open session (a session open past its day is a missing clock-out, not work). */
        NONE
    }

    /**
     * @param state            from the employee's open session, if any
     * @param workedToday      a session already started on the employee's current day
     * @param scheduledToday   the day has a target (schedule, no public holiday, employed)
     * @param onApprovedLeave  an approved leave day covers the current day
     */
    record EmployeeToday(LiveState state, boolean workedToday, boolean scheduledToday, boolean onApprovedLeave) {
    }

    /** Leave days of one employee relative to their current day. */
    record EmployeeLeave(LocalDate today, List<LocalDate> approvedDays) {
    }

    private OverviewCalculator() {
    }

    /** "Not started" = scheduled today, not on approved leave, no session today and none open. */
    static DashboardAttendance attendance(Collection<EmployeeToday> employees) {
        int working = 0;
        int onBreak = 0;
        int notStarted = 0;
        for (EmployeeToday employee : employees) {
            switch (employee.state()) {
                case WORKING -> working++;
                case ON_BREAK -> onBreak++;
                case NONE -> {
                    if (employee.scheduledToday() && !employee.onApprovedLeave() && !employee.workedToday()) {
                        notStarted++;
                    }
                }
            }
        }
        return new DashboardAttendance(working, onBreak, notStarted);
    }

    /** Employees on approved leave today, and employees with approved leave on any of the next seven days. */
    static DashboardLeave leave(Collection<EmployeeLeave> employees) {
        int today = 0;
        int upcoming = 0;
        for (EmployeeLeave employee : employees) {
            LocalDate tomorrow = employee.today().plusDays(1);
            LocalDate lastDay = employee.today().plusDays(7);
            if (employee.approvedDays().contains(employee.today())) {
                today++;
            }
            if (employee.approvedDays().stream().anyMatch(day -> !day.isBefore(tomorrow) && !day.isAfter(lastDay))) {
                upcoming++;
            }
        }
        return new DashboardLeave(today, upcoming);
    }

    /** From the employee's open session; one running past its day (overdue) is a missing clock-out. */
    static LiveState state(@Nullable SessionView openSession) {
        if (openSession == null || !openSession.open() || openSession.overdue()) {
            return LiveState.NONE;
        }
        return openSession.onBreak() ? LiveState.ON_BREAK : LiveState.WORKING;
    }
}
