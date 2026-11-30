package com.fiberglassaa.timesheet;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** GET /timesheets/summary: the same figures as the week and month views, within the caller's scope only. */
class TimesheetSummaryIntegrationTest extends AttendanceIntegrationTestBase {

    private static final String SUMMARY = "/api/v1/timesheets/summary";
    private static final List<String> SHARED_FIELDS = List.of("targetMinutes", "workedMinutes", "creditedMinutes",
            "breakMinutes", "overtimeMinutes", "remainingMinutes", "workingDays", "workedDays");

    Account worker;
    Account supervisor;
    Account outsider;
    UUID team;
    UUID otherTeam;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.member(otherTeam, outsider.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
    }

    @Test
    void rowsEqualTheMonthAndWeekViewsOfTheSameEmployee() throws Exception {
        recordOvertimeWeek();
        recordDrawnWeek();
        approvedAnnualLeave(worker.employeeId(), LocalDate.of(2026, 11, 25));
        String hr = api.bearer(data.account("HR_MANAGER", "EMPLOYEE"), "HR_MANAGER", "EMPLOYEE");

        String month = api.fetch(hr, "/api/v1/employees/{id}/timesheets/month?month=2026-11", worker.employeeId());
        String mobileMonth = api.fetch(api.employee(worker), "/api/v1/me/timesheets/month?month=2026-11");
        Map<String, Object> monthRow = row(hr, "2026-11-01", "2026-11-30");
        for (String field : SHARED_FIELDS) {
            assertThat(monthRow.get(field)).as(field).isEqualTo(AttendanceTestClient.read(month, "$." + field))
                    .isEqualTo(AttendanceTestClient.read(mobileMonth, "$." + field));
        }
        // The data must exercise the figures, not compare zeros.
        assertThat(monthRow.get("overtimeMinutes")).isEqualTo(480);
        assertThat(monthRow.get("creditedMinutes")).isEqualTo(480);

        String week = api.fetch(hr, "/api/v1/employees/{id}/timesheets/week?date=2026-11-27", worker.employeeId());
        Map<String, Object> weekRow = row(hr, "2026-11-23", "2026-11-29");
        for (String field : SHARED_FIELDS) {
            assertThat(weekRow.get(field)).as(field).isEqualTo(AttendanceTestClient.read(week, "$." + field));
        }

        // Missing minutes and status counts follow from the month's own days.
        List<Map<String, Object>> days = AttendanceTestClient.read(month, "$.days");
        int missing = 0;
        int missingClockOut = 0;
        int incomplete = 0;
        for (Map<String, Object> day : days) {
            boolean past = LocalDate.parse((String) day.get("date")).isBefore(LocalDate.of(2026, 11, 27));
            int target = (Integer) day.get("targetMinutes");
            if (past && target > 0 && !Boolean.TRUE.equals(day.get("inProgress"))) {
                missing += Math.max(0, target - (Integer) day.get("workedMinutes") - (Integer) day.get("creditedMinutes"));
            }
            List<?> statuses = (List<?>) day.get("statuses");
            missingClockOut += statuses.contains("MISSING_CLOCK_OUT") ? 1 : 0;
            incomplete += statuses.contains("INCOMPLETE") ? 1 : 0;
        }
        assertThat(monthRow.get("missingMinutes")).isEqualTo(missing);
        assertThat(missing).isPositive();
        assertThat((Object) at(monthRow, "$.statusDays.missingClockOut")).isEqualTo(missingClockOut).isEqualTo(1);
        assertThat((Object) at(monthRow, "$.statusDays.incomplete")).isEqualTo(incomplete);
        assertThat(monthRow.get("openIssues")).isEqualTo(1);
        assertThat((Object) at(monthRow, "$.team.id")).isEqualTo(team.toString());
    }

    @Test
    void aSupervisorSeesOnlyTheirTeams() throws Exception {
        String bearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        String all = api.fetch(bearer, SUMMARY + "?from=2026-11-01&to=2026-11-30");
        assertThat(AttendanceTestClient.<List<String>>read(all, "$.items[*].employee.id"))
                .containsExactlyInAnyOrder(worker.employeeId().toString(), supervisor.employeeId().toString());
        assertThat(AttendanceTestClient.<Integer>read(all, "$.totalItems")).isEqualTo(2);

        String byTeam = api.fetch(bearer, SUMMARY + "?from=2026-11-01&to=2026-11-30&teamId=" + team);
        assertThat(AttendanceTestClient.<List<String>>read(byTeam, "$.items[*].employee.id"))
                .containsExactly(worker.employeeId().toString());
        String foreignTeam = api.fetch(bearer, SUMMARY + "?from=2026-11-01&to=2026-11-30&teamId=" + otherTeam);
        assertThat(AttendanceTestClient.<Integer>read(foreignTeam, "$.totalItems")).isZero();

        api.getRaw(bearer, SUMMARY + "?from=2026-11-01&to=2026-11-30&employeeId=" + outsider.employeeId())
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void companyWideReadersFilterByEmployeeTeamAndSearch() throws Exception {
        String payroll = api.bearer(data.account("PAYROLL"), "PAYROLL");

        String one = api.fetch(payroll, SUMMARY + "?from=2026-11-01&to=2026-11-30&employeeId=" + outsider.employeeId());
        assertThat(AttendanceTestClient.<List<String>>read(one, "$.items[*].employee.id"))
                .containsExactly(outsider.employeeId().toString());
        String byTeam = api.fetch(payroll, SUMMARY + "?from=2026-11-01&to=2026-11-30&teamId=" + otherTeam);
        assertThat(AttendanceTestClient.<List<String>>read(byTeam, "$.items[*].employee.id"))
                .containsExactly(outsider.employeeId().toString());
        String bySearch = api.fetch(payroll, SUMMARY + "?from=2026-11-01&to=2026-11-30&search="
                + worker.employeeNumber().toLowerCase());
        assertThat(AttendanceTestClient.<List<String>>read(bySearch, "$.items[*].employee.id"))
                .containsExactly(worker.employeeId().toString());
    }

    @Test
    void aDueAutoStopIsAppliedBeforeTheRowIsComputed() throws Exception {
        clock.setBerlin("2026-11-25T08:00");
        api.sync(worker, located(WORK_START, "2026-11-25T07:00", site));
        clock.setBerlin("2026-11-26T09:00");
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");

        // The summary is the first read after the session became due for its system stop at midnight.
        Map<String, Object> row = row(hr, "2026-11-23", "2026-11-29");
        String week = api.fetch(hr, "/api/v1/employees/{id}/timesheets/week?date=2026-11-25", worker.employeeId());

        assertThat(row.get("workedMinutes")).isEqualTo(0).isEqualTo(AttendanceTestClient.read(week, "$.workedMinutes"));
        assertThat((Object) at(row, "$.statusDays.missingClockOut")).isEqualTo(1);
    }

    @Test
    void leftEmployeesOnlyAppearForPeriodsTheyWorkedIn() throws Exception {
        jdbc.update("update employees set left_on = ? where id = ?", LocalDate.of(2026, 10, 31), outsider.employeeId());
        String payroll = api.bearer(data.account("PAYROLL"), "PAYROLL");

        String november = api.fetch(payroll, SUMMARY + "?from=2026-11-01&to=2026-11-30&teamId=" + otherTeam);
        assertThat(AttendanceTestClient.<Integer>read(november, "$.totalItems")).isZero();
        String october = api.fetch(payroll, SUMMARY + "?from=2026-10-01&to=2026-10-31&teamId=" + otherTeam);
        assertThat(AttendanceTestClient.<Integer>read(october, "$.totalItems")).isEqualTo(1);
    }

    @Test
    void employeesWithoutManagementPermissionsAndAnonymousCallersAreRefused() throws Exception {
        api.getRaw(api.employee(worker), SUMMARY + "?from=2026-11-01&to=2026-11-30")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        api.getRaw("", SUMMARY + "?from=2026-11-01&to=2026-11-30").andExpect(status().isUnauthorized());
    }

    @Test
    void thePeriodIsCheckedAndLimited() throws Exception {
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");

        api.getRaw(hr, SUMMARY + "?from=2026-11-30&to=2026-11-01")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("to"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
        api.getRaw(hr, SUMMARY + "?from=2026-01-01&to=2026-04-03")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LARGE"));
        api.getRaw(hr, SUMMARY + "?from=2026-01-01&to=2026-04-02&size=1").andExpect(status().isOk());
        api.getRaw(hr, SUMMARY + "?from=2026-11-01").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        api.getRaw(hr, SUMMARY + "?from=2026-11-01&to=2026-11-30&sort=workedMinutes")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("sort"));
    }

    private Map<String, Object> row(String bearer, String from, String to) throws Exception {
        String body = api.fetch(bearer, SUMMARY + "?from={from}&to={to}&employeeId={id}", from, to,
                worker.employeeId());
        List<Map<String, Object>> items = AttendanceTestClient.read(body, "$.items");
        assertThat(items).hasSize(1);
        return items.getFirst();
    }

    private static <T> T at(Map<String, Object> row, String path) {
        return com.jayway.jsonpath.JsonPath.read(row, path);
    }

    /** KW 47 with Buß- und Bettag: four workdays of target, five days of 8 h worked = 8 h overtime. */
    private void recordOvertimeWeek() throws Exception {
        for (int day = 16; day <= 20; day++) {
            String date = "2026-11-" + day;
            api.sync(worker, located(WORK_START, date + "T07:00", site), event(BREAK_START, date + "T12:00"),
                    event(BREAK_END, date + "T12:30"), located(WORK_STOP, date + "T15:30"));
        }
    }

    /** KW 48 as drawn: two full days, leave on Wednesday, a missing clock-out and today in progress. */
    private void recordDrawnWeek() throws Exception {
        api.sync(worker,
                located(WORK_START, "2026-11-23T07:02", site), event(BREAK_START, "2026-11-23T12:00"),
                event(BREAK_END, "2026-11-23T12:45"), located(WORK_STOP, "2026-11-23T16:14"),
                located(WORK_START, "2026-11-24T06:58", site), event(BREAK_START, "2026-11-24T09:30"),
                event(BREAK_END, "2026-11-24T09:45"), located(WORK_STOP, "2026-11-24T16:35"),
                located(WORK_START, "2026-11-26T07:05", site), event(BREAK_START, "2026-11-26T12:10"),
                event(BREAK_END, "2026-11-26T12:55"),
                located(WORK_START, "2026-11-27T07:12", site), event(BREAK_START, "2026-11-27T09:30"),
                event(BREAK_END, "2026-11-27T10:00"));
    }

    private void approvedAnnualLeave(UUID employeeId, LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        Timestamp decided = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, 'ANNUAL', ?, ?, 1, 0, 'APPROVED', ?, ?, ?)""",
                request, number, employeeId, day, day, decided, decided, supervisor.userId());
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }
}
