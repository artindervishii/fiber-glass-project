package com.fiberglassaa.dashboard;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * GET /dashboard/overview on Thursday 26 Nov 2026, 09:00 in Berlin. Crew: working, on break, not started, on
 * leave today, on leave next Monday, a missing clock-out from yesterday, and an outsider who is working.
 */
class DashboardOverviewTest extends AttendanceIntegrationTestBase {

    private static final String OVERVIEW = "/api/v1/dashboard/overview";

    Account supervisor;
    Account working;
    Account onBreak;
    Account notStarted;
    Account onLeaveToday;
    Account onLeaveMonday;
    Account forgotToStop;
    Account outsider;
    UUID team;
    UUID otherTeam;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-26T09:00");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        working = data.account("EMPLOYEE");
        onBreak = data.account("EMPLOYEE");
        notStarted = data.account("EMPLOYEE");
        onLeaveToday = data.account("EMPLOYEE");
        onLeaveMonday = data.account("EMPLOYEE");
        forgotToStop = data.account("EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        otherTeam = data.team(TestData.unique("Crew"), true);
        data.supervisor(team, supervisor.employeeId());
        for (Account member : new Account[] {working, onBreak, notStarted, onLeaveToday, onLeaveMonday, forgotToStop}) {
            data.member(team, member.employeeId());
        }
        data.member(otherTeam, outsider.employeeId());

        // One hour a week of target: Monday's two hours and this morning's two hours are 3 h overtime.
        UUID tinySchedule = data.schedule(TestData.unique("Monday hour"), 60);
        jdbc.update("update employees set work_schedule_id = ? where id = ?", tinySchedule, working.employeeId());
        api.sync(working, located(WORK_START, "2026-11-23T07:00"), located(WORK_STOP, "2026-11-23T09:00"),
                located(WORK_START, "2026-11-26T07:00"));
        api.sync(onBreak, located(WORK_START, "2026-11-26T07:00"), event(BREAK_START, "2026-11-26T08:50"));
        api.sync(forgotToStop, located(WORK_START, "2026-11-25T07:00"));
        api.sync(outsider, located(WORK_START, "2026-11-26T06:30"));

        leave(onLeaveToday, "APPROVED", LocalDate.of(2026, 11, 26));
        leave(onLeaveMonday, "APPROVED", LocalDate.of(2026, 11, 30));
        leave(working, "PENDING", LocalDate.of(2026, 12, 10));
        leave(supervisor, "PENDING", LocalDate.of(2026, 12, 11));
        leave(outsider, "PENDING", LocalDate.of(2026, 12, 14));
    }

    @Test
    void aSupervisorCountsTheirTeamsOnlyAndNeverTheirOwnRequests() throws Exception {
        api.getRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), OVERVIEW)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.attendance.onBreak").value(1))
                // notStarted, onLeaveMonday, forgotToStop and the supervisor themself (team scope includes self).
                .andExpect(jsonPath("$.attendance.notStartedToday").value(4))
                .andExpect(jsonPath("$.missingClockOuts").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1))
                .andExpect(jsonPath("$.leave.onLeaveToday").value(1))
                .andExpect(jsonPath("$.leave.onLeaveNext7Days").value(1))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180))
                .andExpect(jsonPath("$.generatedAt").value("2026-11-26T08:00:00Z"));
    }

    @Test
    void aTeamFilterNarrowsAndNeverWidens() throws Exception {
        api.getRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), OVERVIEW + "?teamId=" + otherTeam)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(0))
                .andExpect(jsonPath("$.attendance.notStartedToday").value(0))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(0))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(0));

        String hr = api.bearer(data.account("HR_MANAGER", "EMPLOYEE"), "HR_MANAGER", "EMPLOYEE");
        api.getRaw(hr, OVERVIEW + "?teamId=" + team)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.attendance.notStartedToday").value(3))
                .andExpect(jsonPath("$.missingClockOuts").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180));
        api.getRaw(hr, OVERVIEW + "?teamId=" + otherTeam)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1));
    }

    @Test
    void partsWithoutTheirPermissionAreAbsent() throws Exception {
        api.getRaw(api.bearer(data.account("PAYROLL"), "PAYROLL"), OVERVIEW + "?teamId=" + team)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.leave.onLeaveToday").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").doesNotExist())
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180));
    }

    @Test
    void employeesWithoutManagementPermissionsAndAnonymousCallersAreRefused() throws Exception {
        api.getRaw(api.employee(working), OVERVIEW)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        api.getRaw("", OVERVIEW).andExpect(status().isUnauthorized());
    }

    private void leave(Account employee, String status, LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        Timestamp now = Timestamp.from(clock.instant());
        boolean approved = "APPROVED".equals(status);
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, 'ANNUAL', ?, ?, 1, 0, ?, ?, ?, ?)""",
                request, number, employee.employeeId(), day, day, status, now, approved ? now : null,
                approved ? supervisor.userId() : null);
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }
}
