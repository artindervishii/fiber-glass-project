package com.fiberglassaa.weekreview;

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
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Weekly hours review: the rows carry the week's hours, approval and questions are versioned and audited, a pending
 * correction blocks approval, and an approved week reopens when its hours change afterwards.
 */
class WeekReviewFlowTest extends AttendanceIntegrationTestBase {

    private static final String LIST = "/api/v1/week-reviews";
    private static final String ONE = "/api/v1/employees/{id}/week-reviews/{week}";
    private static final String WEEK_47 = "2026-11-16";

    Account worker;
    Account supervisor;
    Account outsider;
    UUID team;
    UUID site;
    String reviewer;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.member(data.team(TestData.unique("Crew"), true), outsider.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    @Test
    void anApprovedWeekReopensWhenALateEventArrivesAndIsApprovedAgain() throws Exception {
        recordWeek47();

        String list = api.fetch(reviewer, LIST + "?weekStart=" + WEEK_47);
        assertThat(AttendanceTestClient.<List<String>>read(list, "$.items[*].employee.id"))
                .containsExactlyInAnyOrder(worker.employeeId().toString(), supervisor.employeeId().toString());
        Map<String, Object> row = rowOf(list, worker);
        assertThat(row).containsEntry("status", "NOT_REVIEWED").containsEntry("version", 0)
                .containsEntry("weekComplete", true).containsEntry("weekEnd", "2026-11-22")
                .containsEntry("workedMinutes", 2400).containsEntry("targetMinutes", 1920)
                .containsEntry("overtimeMinutes", 480).containsEntry("breakMinutes", 150)
                .containsEntry("pendingCorrectionDays", 0).doesNotContainKey("reviewedAt");
        assertThat((List<?>) row.get("days")).hasSize(7);
        assertThat((List<?>) row.get("history")).isEmpty();
        assertThat(((Map<?, ?>) row.get("team")).get("id")).isEqualTo(team.toString());

        String overview = api.fetch(reviewer, LIST + "/overview?weekStart=" + WEEK_47);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.employees")).isEqualTo(2);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.notReviewed")).isEqualTo(2);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.readyToApprove")).isEqualTo(2);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.workedMinutes")).isEqualTo(2400);
        assertThat(AttendanceTestClient.<Integer>read(overview, "$.employeesWithOvertime")).isEqualTo(1);

        String approved = api.postRaw(reviewer, ONE + "/approve", Map.of("note", "Checked against the site log",
                        "version", 0), worker.employeeId(), WEEK_47)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<String>read(approved, "$.status")).isEqualTo("APPROVED");
        assertThat(AttendanceTestClient.<String>read(approved, "$.reviewedByName"))
                .isEqualTo("Test " + supervisor.employeeNumber());
        assertThat(AttendanceTestClient.<String>read(approved, "$.message")).isEqualTo("Checked against the site log");
        assertThat(AttendanceTestClient.<Integer>read(approved, "$.version")).isEqualTo(1);
        assertThat(AttendanceTestClient.<List<String>>read(approved, "$.history[*].action")).containsExactly("APPROVED");
        api.postRaw(reviewer, ONE + "/approve", Map.of(), worker.employeeId(), WEEK_47)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CONFLICT"));

        assertThat(ids(api.fetch(reviewer, LIST + "?weekStart=" + WEEK_47 + "&status=APPROVED")))
                .containsExactly(worker.employeeId().toString());
        assertThat(ids(api.fetch(reviewer, LIST + "?weekStart=" + WEEK_47 + "&status=NOT_REVIEWED")))
                .containsExactly(supervisor.employeeId().toString());

        // Saturday's work arrives after the approval.
        api.sync(worker, located(WORK_START, "2026-11-21T08:00", site), located(WORK_STOP, "2026-11-21T10:00"));
        String reopened = api.fetch(reviewer, ONE, worker.employeeId(), WEEK_47);
        assertThat(AttendanceTestClient.<String>read(reopened, "$.status")).isEqualTo("REOPENED");
        assertThat(AttendanceTestClient.<String>read(reopened, "$.reopenReason")).isEqualTo("ATTENDANCE_CHANGED");
        assertThat(AttendanceTestClient.<String>read(reopened, "$.reopenedAt")).isNotNull();
        assertThat(AttendanceTestClient.<Integer>read(reopened, "$.workedMinutes")).isEqualTo(2520);
        assertThat(AttendanceTestClient.<List<String>>read(reopened, "$.history[*].action"))
                .containsExactly("APPROVED", "REOPENED");
        assertThat(openWeekAlerts()).isEqualTo(1);

        api.postRaw(reviewer, ONE + "/approve", Map.of("version", 1), worker.employeeId(), WEEK_47)
                .andExpect(status().isConflict());
        api.postRaw(reviewer, ONE + "/approve", Map.of("version", 2), worker.employeeId(), WEEK_47)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.reopenReason").doesNotExist());
        assertThat(openWeekAlerts()).isZero();
        assertThat(count("select count(*) from audit_events where subject_employee_id = ? and action in "
                + "('WEEK_APPROVED', 'WEEK_REOPENED')", worker.employeeId())).isEqualTo(3);
    }

    @Test
    void aQuestionReachesTheEmployeeAndAPendingCorrectionBlocksApproval() throws Exception {
        recordWeek47();

        String asked = api.postRaw(reviewer, ONE + "/request-clarification",
                        Map.of("message", "Tuesday has a short break. Is that right?", "version", 0),
                        worker.employeeId(), WEEK_47)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<String>read(asked, "$.status")).isEqualTo("CLARIFICATION_REQUESTED");
        assertThat(AttendanceTestClient.<String>read(asked, "$.message"))
                .isEqualTo("Tuesday has a short break. Is that right?");
        Map<String, Object> notification = jdbc.queryForMap("""
                select title, body, target_screen, target_date from notifications
                where employee_id = ? and type = 'WEEK_CLARIFICATION_REQUESTED'""", worker.employeeId());
        // The heading is in the employee's language (the company default, German, here).
        assertThat(notification).containsEntry("title", "Frage zu deinen Stunden")
                .containsEntry("body", "Tuesday has a short break. Is that right?")
                .containsEntry("target_screen", "DAY");
        assertThat(notification.get("target_date").toString()).isEqualTo(WEEK_47);
        api.postRaw(reviewer, ONE + "/request-clarification", Map.of("message", "Again?", "version", 0),
                worker.employeeId(), WEEK_47).andExpect(status().isConflict());

        UUID correction = correctBreak("2026-11-17");
        api.getRaw(reviewer, ONE, worker.employeeId(), WEEK_47).andExpect(jsonPath("$.pendingCorrectionDays").value(1));
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(reviewer, LIST + "/overview?weekStart=" + WEEK_47),
                "$.employeesWithPendingCorrections")).isEqualTo(1);
        api.postRaw(reviewer, ONE + "/approve", Map.of(), worker.employeeId(), WEEK_47)
                .andExpect(status().isConflict());

        // Approving the correction does not reopen a week that is not approved; then the week can be approved.
        api.postRaw(reviewer, "/api/v1/time-corrections/{id}/approve", Map.of(), correction)
                .andExpect(status().isOk());
        api.postRaw(reviewer, ONE + "/approve", Map.of(), worker.employeeId(), WEEK_47)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.history[*].action").value(org.hamcrest.Matchers.contains(
                        "CLARIFICATION_REQUESTED", "APPROVED")));

        // A correction approved after the week was approved reopens it.
        UUID later = correctBreak("2026-11-19");
        api.postRaw(reviewer, "/api/v1/time-corrections/{id}/approve", Map.of(), later).andExpect(status().isOk());
        api.getRaw(reviewer, ONE, worker.employeeId(), WEEK_47)
                .andExpect(jsonPath("$.status").value("REOPENED"))
                .andExpect(jsonPath("$.reopenReason").value("CORRECTION_APPROVED"));
    }

    @Test
    void onlyReviewersInScopeDecideAndNeverOnTheirOwnWeek() throws Exception {
        Account hr = data.account("HR_MANAGER", "EMPLOYEE");
        String hrBearer = api.bearer(hr, "HR_MANAGER", "EMPLOYEE");

        api.getRaw(api.employee(worker), LIST + "?weekStart=" + WEEK_47).andExpect(status().isForbidden());
        api.getRaw(reviewer, ONE, outsider.employeeId(), WEEK_47).andExpect(status().isForbidden());
        api.postRaw(reviewer, ONE + "/approve", Map.of(), outsider.employeeId(), WEEK_47)
                .andExpect(status().isForbidden());
        api.postRaw(api.employee(worker), ONE + "/approve", Map.of(), worker.employeeId(), WEEK_47)
                .andExpect(status().isForbidden());
        api.postRaw(hrBearer, ONE + "/approve", Map.of(), hr.employeeId(), WEEK_47)
                .andExpect(status().isForbidden());
        api.postRaw(hrBearer, ONE + "/approve", Map.of(), outsider.employeeId(), WEEK_47)
                .andExpect(status().isOk());
        api.postRaw(hrBearer, ONE + "/approve", Map.of(), UUID.randomUUID(), WEEK_47)
                .andExpect(status().isNotFound());
        api.getRaw("", LIST + "?weekStart=" + WEEK_47).andExpect(status().isUnauthorized());

        api.getRaw(reviewer, LIST + "?weekStart=2026-11-17").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("weekStart"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
        api.postRaw(reviewer, ONE + "/approve", Map.of(), worker.employeeId(), "2026-11-30")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        api.postRaw(reviewer, ONE + "/request-clarification", Map.of("message", " "), worker.employeeId(), WEEK_47)
                .andExpect(status().isBadRequest());

        // The running week can already be approved; it is shown as not complete.
        api.postRaw(reviewer, ONE + "/approve", Map.of(), worker.employeeId(), "2026-11-23")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weekComplete").value(false));
    }

    /** KW 47 with Buß- und Bettag: five days of 8 h worked with 30 min breaks against four days of target. */
    private void recordWeek47() throws Exception {
        for (int day = 16; day <= 20; day++) {
            String date = "2026-11-" + day;
            api.sync(worker, located(WORK_START, date + "T07:00", site), event(BREAK_START, date + "T12:00"),
                    event(BREAK_END, date + "T12:30"), located(WORK_STOP, date + "T15:30"));
        }
    }

    /** The worker asks for a 45-minute break on the day; returns the pending correction. */
    private UUID correctBreak(String date) throws Exception {
        UUID session = jdbc.queryForObject("select id from work_sessions where employee_id = ? and work_date = ?",
                UUID.class, worker.employeeId(), LocalDate.parse(date));
        Map<String, Object> body = new HashMap<>();
        body.put("date", date);
        body.put("sessionId", session.toString());
        body.put("type", "WRONG_BREAK");
        body.put("requested", Map.of("breakMinutes", 45));
        body.put("reasonCode", "FORGOT_BREAK");
        String created = api.postRaw(api.employee(worker), "/api/v1/me/time-corrections", body)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(AttendanceTestClient.read(created, "$.id"));
    }

    private int openWeekAlerts() {
        return count("select count(*) from admin_alerts where type = 'WEEK_REOPENED' and employee_id = ? "
                + "and resolved_at is null", worker.employeeId());
    }

    private static Map<String, Object> rowOf(String list, Account account) {
        List<Map<String, Object>> rows = AttendanceTestClient.read(list,
                "$.items[?(@.employee.id=='" + account.employeeId() + "')]");
        assertThat(rows).hasSize(1);
        return rows.getFirst();
    }

    private static List<String> ids(String list) {
        return AttendanceTestClient.read(list, "$.items[*].employee.id");
    }
}
