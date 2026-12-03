package com.fiberglassaa.notifications;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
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
import com.fiberglassaa.attendance.MutableClock;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Alerts that follow a correction request and flagged attendance events until someone deals with them, and
 * correction requests in the global search.
 */
class ReviewAlertsFlowTest extends AttendanceIntegrationTestBase {

    private static final String RESOLVE = "/api/v1/attendance/events/{id}/resolve";

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    TransactionTemplate transactions;

    Account worker;
    Account supervisor;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T13:00");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
    }

    @Test
    void aCorrectionRequestAlertsItsReviewersUntilItIsCancelledOrDecided() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-25T07:00", site), event(BREAK_START, "2026-11-25T12:00"),
                event(BREAK_END, "2026-11-25T12:30"), located(WORK_STOP, "2026-11-25T15:30", site));
        String reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        UUID first = correctBreak();

        String open = openAlerts(reviewer, "REQUESTS");
        assertThat(AttendanceTestClient.<Integer>read(open, "$.totalItems")).isEqualTo(1);
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].type")).isEqualTo("CORRECTION_SUBMITTED");
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].employee.id"))
                .isEqualTo(worker.employeeId().toString());
        assertThat(AttendanceTestClient.<Map<String, String>>read(open, "$.items[0].params"))
                .isEqualTo(Map.of("date", "2026-11-25", "type", "WRONG_BREAK", "reason", "FORGOT_BREAK"));
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].target.type")).isEqualTo("TIME_CORRECTION");
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].target.id")).isEqualTo(first.toString());
        // Neither the employee nor another team's supervisor is alerted.
        String stranger = api.bearer(data.account("SUPERVISOR", "EMPLOYEE"), "SUPERVISOR", "EMPLOYEE");
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(stranger, "REQUESTS"), "$.totalItems")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(api.employee(worker), "REQUESTS"), "$.totalItems"))
                .isZero();

        api.postRaw(api.employee(worker), "/api/v1/me/time-corrections/{id}/cancel", Map.of(), first)
                .andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(reviewer, "REQUESTS"), "$.totalItems")).isZero();

        UUID second = correctBreak();
        assertThat(AttendanceTestClient.<List<String>>read(openAlerts(reviewer, "REQUESTS"), "$.items[*].target.id"))
                .containsExactly(second.toString());

        // Search finds the employee's requests, the pending one first; outside the scope nothing.
        api.getRaw(reviewer, "/api/v1/search?q={q}&types=TIME_CORRECTION", worker.employeeNumber())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(1))
                .andExpect(jsonPath("$.groups[0].type").value("TIME_CORRECTION"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(2))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(second.toString()))
                .andExpect(jsonPath("$.groups[0].items[0].title").value("FORGOT_BREAK"))
                .andExpect(jsonPath("$.groups[0].items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.groups[0].items[0].date").value("2026-11-25"))
                .andExpect(jsonPath("$.groups[0].items[0].employee.id").value(worker.employeeId().toString()))
                .andExpect(jsonPath("$.groups[0].items[1].id").value(first.toString()))
                .andExpect(jsonPath("$.groups[0].items[1].status").value("CANCELLED"));
        api.getRaw(stranger, "/api/v1/search?q={q}&types=TIME_CORRECTION", worker.employeeNumber())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(0));

        api.postRaw(reviewer, "/api/v1/time-corrections/{id}/approve", Map.of(), second).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(reviewer, "REQUESTS"), "$.totalItems")).isZero();
        assertThat(count("select count(*) from admin_alerts where type = 'CORRECTION_SUBMITTED' and employee_id = ? "
                + "and resolved_at is not null", worker.employeeId())).isEqualTo(2);
    }

    @Test
    void aSyncAlertClosesOnceNoneOfTheEmployeesEventsWaitForReview() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        Map<String, Object> firstStart = located(WORK_START, "2026-11-25T07:00", site);
        firstStart.put("location", Map.of("status", "UNAVAILABLE"));
        Map<String, Object> secondStart = located(WORK_START, "2026-11-26T07:00", site);
        secondStart.put("location", Map.of("status", "UNAVAILABLE"));
        String synced = api.sync(worker, firstStart, located(WORK_STOP, "2026-11-25T15:00", site), secondStart,
                located(WORK_STOP, "2026-11-26T15:00", site));
        UUID first = UUID.fromString(read(synced, "$.results[0].eventId"));
        UUID second = UUID.fromString(read(synced, "$.results[2].eventId"));
        String reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        String open = openAlerts(reviewer, "SYSTEM");
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].type")).isEqualTo("SYNC_PROBLEM");
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].params.count")).isEqualTo("2");
        assertThat(AttendanceTestClient.<String>read(open, "$.items[0].target.id")).isEqualTo(first.toString());

        // The event the alert points at is settled, but the other one still waits.
        api.postRaw(reviewer, RESOLVE, Map.of("decision", "ACCEPT"), first).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(reviewer, "SYSTEM"), "$.totalItems")).isEqualTo(1);
        api.postRaw(reviewer, RESOLVE, Map.of("decision", "ACCEPT"), second).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(reviewer, "SYSTEM"), "$.totalItems")).isZero();
    }

    @Test
    void acceptingTheSystemStopClosesTheMissedClockOut() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));
        clock.setBerlin("2026-11-27T07:00");
        api.myStatus(worker);
        UUID session = jdbc.queryForObject("select id from work_sessions where employee_id = ? and work_date = ?",
                UUID.class, worker.employeeId(), LocalDate.parse("2026-11-26"));
        UUID systemStop = jdbc.queryForObject(
                "select id from attendance_events where employee_id = ? and source = 'SYSTEM'", UUID.class,
                worker.employeeId());
        transactions.executeWithoutResult(status -> events.publishEvent(
                new MissedClockOutDetected(worker.employeeId(), session, LocalDate.parse("2026-11-26"))));
        String reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        assertThat(AttendanceTestClient.<List<String>>read(openAlerts(reviewer, "ATTENDANCE"), "$.items[*].type"))
                .containsExactly("MISSED_CLOCK_OUT");

        api.postRaw(reviewer, RESOLVE, Map.of("decision", "ACCEPT", "correctedOccurredAt",
                MutableClock.berlin("2026-11-26T16:00").toString()), systemStop).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(openAlerts(reviewer, "ATTENDANCE"), "$.totalItems")).isZero();
    }

    /** The worker asks for a 45-minute break on 2026-11-25; returns the pending correction. */
    private UUID correctBreak() throws Exception {
        UUID session = jdbc.queryForObject("select id from work_sessions where employee_id = ? and work_date = ?",
                UUID.class, worker.employeeId(), LocalDate.parse("2026-11-25"));
        Map<String, Object> body = new HashMap<>();
        body.put("date", "2026-11-25");
        body.put("sessionId", session.toString());
        body.put("type", "WRONG_BREAK");
        body.put("requested", Map.of("breakMinutes", 45));
        body.put("reasonCode", "FORGOT_BREAK");
        String created = api.postRaw(api.employee(worker), "/api/v1/me/time-corrections", body)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(read(created, "$.id"));
    }

    private String openAlerts(String bearer, String category) throws Exception {
        return api.fetch(bearer, "/api/v1/alerts?category={category}&includeResolved=false", category);
    }
}
