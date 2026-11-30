package com.fiberglassaa.dashboard;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.attendance.SessionEndKind;
import com.fiberglassaa.attendance.SessionView;
import com.fiberglassaa.attendance.api.BreakPeriod;
import com.fiberglassaa.dashboard.OverviewCalculator.EmployeeLeave;
import com.fiberglassaa.dashboard.OverviewCalculator.EmployeeToday;
import com.fiberglassaa.dashboard.OverviewCalculator.LiveState;
import com.fiberglassaa.dashboard.api.DashboardAttendance;
import com.fiberglassaa.dashboard.api.DashboardLeave;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OverviewCalculatorTest {

    private static final LocalDate THURSDAY = LocalDate.of(2026, 11, 26);

    @Test
    void notStartedMeansScheduledNotOnLeaveAndNothingRecordedToday() {
        DashboardAttendance counts = OverviewCalculator.attendance(List.of(
                new EmployeeToday(LiveState.WORKING, true, true, false),
                new EmployeeToday(LiveState.ON_BREAK, true, true, false),
                new EmployeeToday(LiveState.NONE, false, true, false),
                new EmployeeToday(LiveState.NONE, true, true, false),
                new EmployeeToday(LiveState.NONE, false, true, true),
                new EmployeeToday(LiveState.NONE, false, false, false)));

        assertThat(counts).isEqualTo(new DashboardAttendance(1, 1, 1));
    }

    @Test
    void someoneWorkingOnADayOffStillCountsAsWorking() {
        DashboardAttendance counts = OverviewCalculator.attendance(List.of(
                new EmployeeToday(LiveState.WORKING, true, false, true)));

        assertThat(counts).isEqualTo(new DashboardAttendance(1, 0, 0));
    }

    @Test
    void leaveTodayAndInTheNextSevenDaysAreCountedPerEmployee() {
        DashboardLeave counts = OverviewCalculator.leave(List.of(
                new EmployeeLeave(THURSDAY, List.of(THURSDAY, THURSDAY.plusDays(1))),
                new EmployeeLeave(THURSDAY, List.of(THURSDAY.plusDays(7))),
                new EmployeeLeave(THURSDAY, List.of(THURSDAY.plusDays(8))),
                new EmployeeLeave(THURSDAY, List.of())));

        assertThat(counts).isEqualTo(new DashboardLeave(1, 2));
    }

    @Test
    void anOverdueOpenSessionIsNotWork() {
        assertThat(OverviewCalculator.state(null)).isEqualTo(LiveState.NONE);
        assertThat(OverviewCalculator.state(session(false, List.of()))).isEqualTo(LiveState.WORKING);
        assertThat(OverviewCalculator.state(session(false,
                List.of(new BreakPeriod(Instant.parse("2026-11-26T09:00:00Z"), null))))).isEqualTo(LiveState.ON_BREAK);
        assertThat(OverviewCalculator.state(session(true, List.of()))).isEqualTo(LiveState.NONE);
    }

    private static SessionView session(boolean overdue, List<BreakPeriod> breaks) {
        return new SessionView(UUID.randomUUID(), UUID.randomUUID(), THURSDAY, Instant.parse("2026-11-26T06:00:00Z"),
                null, SessionEndKind.OPEN, overdue, null, null, null, null, breaks, null, false, false, false);
    }
}
