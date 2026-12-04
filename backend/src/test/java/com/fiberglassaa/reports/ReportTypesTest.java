package com.fiberglassaa.reports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The drawn report types, previewed over one worker's fortnight: week 47 (Wed 18 Nov is a Saxon holiday) recorded
 * and approved in the weekly hours review; week 48 still running with a sick Monday, a short break on Tuesday and
 * nothing recorded on Wednesday and Thursday.
 */
class ReportTypesTest extends AttendanceIntegrationTestBase {

    private static final String PREVIEW = "/api/v1/reports/preview";
    private static final String FROM = "2026-11-16";
    private static final String TO = "2026-11-27";

    Account worker;
    Account supervisor;
    UUID team;
    UUID site;
    String reviewer;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        for (int day = 16; day <= 20; day++) {
            String date = "2026-11-" + day;
            api.sync(worker, located(WORK_START, date + "T07:00", site), event(BREAK_START, date + "T12:00"),
                    event(BREAK_END, date + "T12:30"), located(WORK_STOP, date + "T15:30"));
        }
        api.sync(worker, located(WORK_START, "2026-11-24T07:00", site), event(BREAK_START, "2026-11-24T12:00"),
                event(BREAK_END, "2026-11-24T12:15"), located(WORK_STOP, "2026-11-24T16:00"));
        sickDay(LocalDate.parse("2026-11-23"));
        api.postRaw(reviewer, "/api/v1/employees/{id}/week-reviews/{week}/approve", Map.of("version", 0),
                worker.employeeId(), FROM).andExpect(status().isOk());
    }

    @Test
    void theCatalogOffersEveryDrawnReportWithItsFilters() throws Exception {
        String definitions = api.fetch(reviewer, "/api/v1/reports/definitions");
        assertThat(AttendanceTestClient.<List<String>>read(definitions, "$[*].key")).containsExactly(
                "TIMESHEET_SUMMARY", "ATTENDANCE_SESSIONS", "LEAVE_REQUESTS", "LEAVE_BALANCES", "WORKING_HOURS",
                "OVERTIME", "BREAK_DURATIONS", "MONTHLY_TIMESHEETS", "ABSENCES", "TEAM_HOURS", "PROJECT_HOURS",
                "PAYROLL_PREPARATION");
        assertThat(AttendanceTestClient.<List<String>>read(definitions,
                "$[?(@.key=='PAYROLL_PREPARATION')].category")).containsExactly("PAYROLL");
        assertThat(AttendanceTestClient.<List<String>>read(definitions,
                "$[?(@.key=='MONTHLY_TIMESHEETS')].parameters[?(@.name=='approval')].defaultValue"))
                .containsExactly("APPROVED_ONLY");
        assertThat(AttendanceTestClient.<List<String>>read(definitions,
                "$[?(@.key=='PROJECT_HOURS')].parameters[?(@.name=='projectId')].type")).containsExactly("PROJECT");

        // Payroll reads hours and leave of everyone: every report. An employee: none.
        String payroll = api.fetch(api.bearer(data.account("PAYROLL"), "PAYROLL"), "/api/v1/reports/definitions");
        assertThat(AttendanceTestClient.<List<String>>read(payroll, "$[*].key")).hasSize(12);
        assertThat(AttendanceTestClient.<List<String>>read(api.fetch(api.employee(worker),
                "/api/v1/reports/definitions"), "$[*].key")).isEmpty();

        preview(api.employee(worker), "PAYROLL_PREPARATION", period()).andExpect(status().isForbidden());
    }

    @Test
    void monthlyTimesheetsAndPayrollIncludeOnlyTheWeeksTheReviewLetsThrough() throws Exception {
        List<List<Object>> approved = rows("MONTHLY_TIMESHEETS", period());
        assertThat(approved).hasSize(7);
        assertThat(approved).allSatisfy(row -> assertThat(row.get(15)).isEqualTo("APPROVED"));
        assertThat(approved.getFirst()).containsSubsequence(worker.employeeNumber(), "Test " + worker.employeeNumber())
                .containsSubsequence("2026-11-16", "WORKDAY", "Europe/Berlin", "2026-11-16 07:00", "2026-11-16 15:30",
                        30, 480, 480, 0);
        assertThat(approved.get(2)).contains("2026-11-18", "HOLIDAY");
        assertThat((String) approved.getFirst().get(13)).startsWith("Project ");

        assertThat(rows("MONTHLY_TIMESHEETS", period("approval", "APPROVED_AND_WAITING"))).hasSize(7);
        List<List<Object>> all = rows("MONTHLY_TIMESHEETS", period("approval", "ALL_RECORDED"));
        assertThat(all).hasSize(12);
        assertThat(all.get(7)).contains("2026-11-23", "SICK", "NOT_REVIEWED");

        List<Object> payroll = rows("PAYROLL_PREPARATION", period()).getFirst();
        // target, worked, credited, overtime, annual, sick, unpaid, other, holidays, excluded, approved weeks, weeks
        assertThat(payroll.subList(5, 18)).containsExactly(1920, 2400, 0, 480, 0, 0, 0, 0, 1, 5, 1, 2,
                "PARTLY_APPROVED");
        List<Object> recorded = rows("PAYROLL_PREPARATION", period("approval", "ALL_RECORDED")).getFirst();
        assertThat(recorded.subList(6, 15)).containsExactly(2925, 480, 480, 0, 1, 0, 0, 1, 0);
    }

    @Test
    void theWeekNoticeSaysWhichWeeksAreApprovedAndWhichTheExportLeavesOut() throws Exception {
        // A colleague whose week 47 the supervisor questioned: the team's week 47 is partly approved.
        Account colleague = data.account("EMPLOYEE");
        data.member(team, colleague.employeeId());
        api.postRaw(reviewer, "/api/v1/employees/{id}/week-reviews/{week}/request-clarification",
                Map.of("message", "Where were you on Monday?"), colleague.employeeId(), FROM)
                .andExpect(status().isOk());
        Map<String, Object> teamPeriod = new HashMap<>(Map.of("from", FROM, "to", TO, "teamId", team.toString()));

        String approvedOnly = weeks("MONTHLY_TIMESHEETS", teamPeriod).andExpect(status().isOk())
                .andExpect(jsonPath("$.approval").value("APPROVED_ONLY"))
                .andExpect(jsonPath("$.employees").value(2))
                .andExpect(jsonPath("$.timesheets").value(4))
                .andExpect(jsonPath("$.approvedTimesheets").value(1))
                .andExpect(jsonPath("$.includedTimesheets").value(1))
                .andReturn().getResponse().getContentAsString();
        List<Map<String, Object>> weeks = AttendanceTestClient.read(approvedOnly, "$.weeks");
        assertThat(weeks).hasSize(2);
        assertThat(weeks.getFirst()).containsAllEntriesOf(Map.of("week", "2026-W47", "weekStart", "2026-11-16",
                "from", "2026-11-16", "to", "2026-11-22", "ended", true, "status", "PARTLY_APPROVED",
                "timesheets", 2, "approved", 1, "clarificationRequested", 1, "includedTimesheets", 1));
        assertThat(weeks.getFirst()).containsEntry("inclusion", "PARTLY_INCLUDED").containsEntry("notReviewed", 0);
        // Week 48 runs until Sunday: cut to the period, not reviewed, not in an export of approved timesheets.
        assertThat(weeks.get(1)).containsAllEntriesOf(Map.of("week", "2026-W48", "weekStart", "2026-11-23",
                "from", "2026-11-23", "to", "2026-11-27", "ended", false, "status", "NOT_APPROVED",
                "timesheets", 2, "approved", 0, "notReviewed", 2, "includedTimesheets", 0));
        assertThat(weeks.get(1)).containsEntry("inclusion", "EXCLUDED").containsEntry("reopened", 0);

        // Waiting weeks join once they have ended; all recorded hours take every week.
        teamPeriod.put("approval", "APPROVED_AND_WAITING");
        weeks("PAYROLL_PREPARATION", teamPeriod).andExpect(status().isOk())
                .andExpect(jsonPath("$.includedTimesheets").value(2))
                .andExpect(jsonPath("$.weeks[0].inclusion").value("INCLUDED"))
                .andExpect(jsonPath("$.weeks[1].inclusion").value("EXCLUDED"));
        teamPeriod.put("approval", "ALL_RECORDED");
        weeks("MONTHLY_TIMESHEETS", teamPeriod)
                .andExpect(jsonPath("$.includedTimesheets").value(4))
                .andExpect(jsonPath("$.weeks[*].inclusion").value(contains("INCLUDED", "INCLUDED")));

        // The preview carries the same notice; reports without an approval option have none.
        preview(reviewer, "MONTHLY_TIMESHEETS", period()).andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalWeeks.employees").value(1))
                .andExpect(jsonPath("$.approvalWeeks.weeks[0].status").value("APPROVED"))
                .andExpect(jsonPath("$.approvalWeeks.weeks[0].inclusion").value("INCLUDED"))
                .andExpect(jsonPath("$.approvalWeeks.weeks[1].inclusion").value("EXCLUDED"));
        preview(reviewer, "WORKING_HOURS", period()).andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalWeeks").doesNotExist());
        weeks("WORKING_HOURS", period()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("report"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        api.postRaw(api.employee(worker), "/api/v1/reports/approval-weeks",
                Map.of("report", "MONTHLY_TIMESHEETS", "parameters", period())).andExpect(status().isForbidden());
    }

    @Test
    void hoursOvertimeAndBreaksPerDayAndWeek() throws Exception {
        List<List<Object>> hours = rows("WORKING_HOURS", period());
        assertThat(hours).extracting(row -> row.get(3)).containsExactly("2026-11-16", "2026-11-17", "2026-11-18",
                "2026-11-19", "2026-11-20", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27");
        assertThat(hours.get(6).subList(3, 14)).containsExactly("2026-11-24", "2026-W48", "WORKDAY", "Europe/Berlin",
                "2026-11-24 07:00", "2026-11-24 16:00", 480, 525, 0, 15, 0);
        assertThat(hours.get(5)).contains("SICK");
        assertThat(hours.get(7).get(15)).isEqualTo("INCOMPLETE");

        List<List<Object>> overtime = rows("OVERTIME", period());
        assertThat(overtime).hasSize(2);
        assertThat(overtime.get(0).subList(3, 10)).containsExactly("2026-W47", "2026-11-16", "2026-11-22", 1920, 2400,
                0, 480);
        assertThat(overtime.get(1).subList(3, 10)).containsExactly("2026-W48", "2026-11-23", "2026-11-27", 2400, 525,
                480, 0);

        List<List<Object>> breaks = rows("BREAK_DURATIONS", period());
        assertThat(breaks).hasSize(6);
        assertThat(breaks.getFirst().subList(4, 10)).containsExactly(480, 30, 30, 30, 0, false);
        assertThat(breaks.getLast().subList(3, 10)).containsExactly("2026-11-24", 525, 15, 15, 30, 15, true);
    }

    @Test
    void absencesTeamsAndProjects() throws Exception {
        List<List<Object>> absences = rows("ABSENCES", period());
        assertThat(absences).extracting(row -> row.subList(3, 6).toString()).containsExactly(
                "[2026-11-23, SICK, APPROVED]", "[2026-11-25, NO_RECORD, null]", "[2026-11-26, NO_RECORD, null]");

        Map<String, Object> ofTeam = period();
        ofTeam.put("teamId", team.toString());
        ofTeam.remove("employeeId");
        List<List<Object>> teams = rows("TEAM_HOURS", ofTeam);
        assertThat(teams).hasSize(1);
        // employees, target, worked, credited, break, overtime, missing, worked days
        assertThat(teams.getFirst().get(1)).isEqualTo(1);
        assertThat(teams.getFirst().subList(4, 11)).containsExactly(4320, 2925, 480, 165, 480, 960, 6);

        UUID project = jdbc.queryForObject("select project_id from job_sites where id = ?", UUID.class, site);
        String code = jdbc.queryForObject("select code from projects where id = ?", String.class, project);
        List<List<Object>> sites = rows("PROJECT_HOURS", period("projectId", project.toString()));
        assertThat(sites).hasSize(1);
        assertThat(sites.getFirst().get(0)).isEqualTo(code);
        assertThat(sites.getFirst().subList(8, 12)).containsExactly(6, 6, 2925, 165);
        preview(reviewer, "PROJECT_HOURS", period("projectId", UUID.randomUUID().toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("parameters.projectId"));
    }

    private Map<String, Object> period(String... extra) {
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("from", FROM);
        parameters.put("to", TO);
        parameters.put("employeeId", worker.employeeId().toString());
        for (int i = 0; i < extra.length; i += 2) {
            parameters.put(extra[i], extra[i + 1]);
        }
        return parameters;
    }

    private List<List<Object>> rows(String report, Map<String, Object> parameters) throws Exception {
        String body = preview(reviewer, report, parameters).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return AttendanceTestClient.read(body, "$.rows");
    }

    private ResultActions weeks(String report, Map<String, Object> parameters) throws Exception {
        return api.postRaw(reviewer, "/api/v1/reports/approval-weeks", Map.of("report", report,
                "parameters", parameters));
    }

    private ResultActions preview(String bearer, String report, Map<String, Object> parameters) throws Exception {
        return api.postRaw(bearer, PREVIEW, Map.of("report", report, "parameters", parameters));
    }

    private void sickDay(LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        Timestamp decided = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, 'SICK', ?, ?, 1, 0, 'APPROVED', ?, ?, ?)""",
                request, number, worker.employeeId(), day, day, decided, decided, supervisor.userId());
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }
}
