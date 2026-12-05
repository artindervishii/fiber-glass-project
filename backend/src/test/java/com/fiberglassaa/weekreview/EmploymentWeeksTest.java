package com.fiberglassaa.weekreview;

import static com.fiberglassaa.attendance.MutableClock.berlin;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Days before an employee existed carry no target, and a week counts only the employees who were active in it:
 * in the employee's own views, the summaries and the weekly review with its overview (the dashboard's "This week").
 */
class EmploymentWeeksTest extends AttendanceIntegrationTestBase {

    private static final String LIST = "/api/v1/week-reviews";
    private static final String OVERVIEW = LIST + "/overview?weekStart={week}";
    private static final String SUMMARY = "/api/v1/timesheets/summary?from={from}&to={to}";
    private static final String WEEK_47 = "2026-11-16";
    private static final String WEEK_48 = "2026-11-23";

    Account worker;
    Account supervisor;
    UUID team;
    String reviewer;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    @Test
    void daysBeforeTheEmployeeRecordWasCreatedHaveNoTargetAndAreNeverIncomplete() throws Exception {
        Account newcomer = data.account("EMPLOYEE");
        data.member(team, newcomer.employeeId());
        // Created on Friday just after midnight in Berlin, which is still Thursday in UTC; no hire date.
        jdbc.update("update employees set created_at = ? where id = ?", Timestamp.from(berlin("2026-11-27T00:30")),
                newcomer.employeeId());
        String own = api.employee(newcomer);

        String week = api.fetch(own, "/api/v1/me/timesheets/week?date=2026-11-27");
        assertThat(AttendanceTestClient.<List<Integer>>read(week, "$.days[*].targetMinutes"))
                .containsExactly(0, 0, 0, 0, 480, 0, 0);
        assertThat(AttendanceTestClient.<List<List<String>>>read(week, "$.days[*].statuses"))
                .allSatisfy(statuses -> assertThat(statuses).isEmpty());
        assertThat(AttendanceTestClient.<Integer>read(week, "$.targetMinutes")).isEqualTo(480);

        String month = api.fetch(own, "/api/v1/me/timesheets/month?month=2026-11");
        List<Map<String, Object>> before = AttendanceTestClient.<List<Map<String, Object>>>read(month, "$.days")
                .stream().filter(day -> ((String) day.get("date")).compareTo("2026-11-27") < 0).toList();
        assertThat(before).hasSize(26).allSatisfy(day -> {
            assertThat(day.get("targetMinutes")).isEqualTo(0);
            assertThat((List<?>) day.get("statuses")).isEmpty();
        });

        // Week 47 was over before the record existed: neither the summary nor the review lists the newcomer.
        assertThat(ids(api.fetch(reviewer, SUMMARY, "2026-11-16", "2026-11-22")))
                .contains(worker.employeeId().toString()).doesNotContain(newcomer.employeeId().toString());
        assertThat(ids(api.fetch(reviewer, LIST + "?weekStart={week}", WEEK_47)))
                .contains(worker.employeeId().toString()).doesNotContain(newcomer.employeeId().toString());

        // Week 48: Friday's target only, and nothing missing or incomplete.
        Map<String, Object> summary = rowOf(api.fetch(reviewer, SUMMARY, "2026-11-23", "2026-11-29"), newcomer);
        assertThat(summary).containsEntry("targetMinutes", 480).containsEntry("missingMinutes", 0);
        Map<String, Object> review = rowOf(api.fetch(reviewer, LIST + "?weekStart={week}", WEEK_48), newcomer);
        assertThat(review).containsEntry("targetMinutes", 480);
        String overview = api.fetch(reviewer, OVERVIEW + "&search={search}", WEEK_48, newcomer.employeeNumber());
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.employees")).isEqualTo(1);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.targetMinutes")).isEqualTo(480);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.incompleteDays")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.missingMinutes")).isZero();

        // A hire date wins over the day the record was created.
        jdbc.update("update employees set hired_on = '2026-11-25' where id = ?", newcomer.employeeId());
        String hired = api.fetch(own, "/api/v1/me/timesheets/week?date=2026-11-27");
        assertThat(AttendanceTestClient.<List<Integer>>read(hired, "$.days[*].targetMinutes"))
                .containsExactly(0, 0, 480, 480, 480, 0, 0);
        assertThat(AttendanceTestClient.<List<String>>read(hired, "$.days[2].statuses")).containsExactly("INCOMPLETE");
        assertThat(AttendanceTestClient.<List<String>>read(hired, "$.days[1].statuses")).isEmpty();
    }

    @Test
    void aWeekCountsOnlyTheEmployeesWhoWereActiveInIt() throws Exception {
        Account leaver = data.account("EMPLOYEE");
        Account gone = data.account("EMPLOYEE");
        data.member(team, leaver.employeeId());
        data.member(team, gone.employeeId());
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        clock.setBerlin("2026-11-13T16:00");
        api.postRaw(hr, "/api/v1/employees/{id}/deactivate", Map.of(), gone.employeeId()).andExpect(status().isOk());
        clock.setBerlin("2026-11-19T16:00");
        api.postRaw(hr, "/api/v1/employees/{id}/deactivate", Map.of(), leaver.employeeId()).andExpect(status().isOk());
        clock.setBerlin("2026-11-27T11:44");

        // Week 47: the leaver worked until Thursday and still counts; whoever left in week 46 does not.
        assertThat(ids(api.fetch(reviewer, LIST + "?weekStart={week}", WEEK_47))).containsExactlyInAnyOrder(
                worker.employeeId().toString(), supervisor.employeeId().toString(), leaver.employeeId().toString());
        api.postRaw(reviewer, "/api/v1/employees/{id}/week-reviews/{week}/approve", Map.of("version", 0),
                leaver.employeeId(), WEEK_47).andExpect(status().isOk());
        String week47 = api.fetch(reviewer, OVERVIEW, WEEK_47);
        assertThat(AttendanceTestClient.<Integer>read(week47, "$.employees")).isEqualTo(3);
        assertThat(AttendanceTestClient.<Integer>read(week47, "$.approved")).isEqualTo(1);
        // Buß- und Bettag leaves four working days of 8 h.
        assertThat(AttendanceTestClient.<Integer>read(week47, "$.targetMinutes")).isEqualTo(3 * 1920);

        // Week 48: nobody deactivated before it counts in the list, the targets, the incomplete days or approvals.
        assertThat(ids(api.fetch(reviewer, LIST + "?weekStart={week}", WEEK_48)))
                .containsExactlyInAnyOrder(worker.employeeId().toString(), supervisor.employeeId().toString());
        String week48 = api.fetch(reviewer, OVERVIEW, WEEK_48);
        assertThat(AttendanceTestClient.<Integer>read(week48, "$.employees")).isEqualTo(2);
        assertThat(AttendanceTestClient.<Integer>read(week48, "$.approved")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(week48, "$.targetMinutes")).isEqualTo(2 * 2400);
        // Monday to Thursday without hours, for each of the two; Friday is today.
        assertThat(AttendanceTestClient.<Integer>read(week48, "$.incompleteDays")).isEqualTo(2 * 4);
        assertThat(ids(api.fetch(reviewer, SUMMARY, "2026-11-23", "2026-11-29")))
                .doesNotContain(leaver.employeeId().toString(), gone.employeeId().toString());

        // Activating again clears the deactivation.
        assertThat(jdbc.queryForObject("select deactivated_at from employees where id = ?", Timestamp.class,
                leaver.employeeId()).toInstant()).isEqualTo(berlin("2026-11-19T16:00"));
        api.postRaw(hr, "/api/v1/employees/{id}/activate", Map.of(), leaver.employeeId()).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select deactivated_at from employees where id = ?", Timestamp.class,
                leaver.employeeId())).isNull();
    }

    private static List<String> ids(String list) {
        return AttendanceTestClient.read(list, "$.items[*].employee.id");
    }

    private static Map<String, Object> rowOf(String list, Account account) {
        List<Map<String, Object>> rows = AttendanceTestClient.read(list,
                "$.items[?(@.employee.id=='" + account.employeeId() + "')]");
        assertThat(rows).hasSize(1);
        return rows.getFirst();
    }
}
