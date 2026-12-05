package com.fiberglassaa.briefings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/**
 * The daily briefing check: reminders 3 days before the due date and on the first overdue day, the overdue alert
 * for briefings.manage holders at most once per briefing and day, and the automatic next round. The run also
 * checks other tests' briefings, so every assertion names this test's own.
 */
class BriefingJobsTest extends AttendanceIntegrationTestBase {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    BriefingJobs jobs;

    Account first;
    Account second;
    Account hr;
    Account supervisor;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T07:00");
        first = data.account("EMPLOYEE");
        second = data.account("EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID crew = data.team(TestData.unique("Crew"), true);
        data.member(crew, first.employeeId());
        data.member(crew, second.employeeId());
        data.supervisor(crew, supervisor.employeeId());
    }

    @Test
    void pendingRecipientsAreRemindedBeforeTheDueDateAndOnceWhenOverdue() throws Exception {
        UUID briefing = publish(LocalDate.of(2026, 12, 6), null);

        jobs.run();
        assertThat(reminders(briefing, first)).isZero();

        clock.setBerlin("2026-12-03T07:00");
        jobs.run();
        jobs.run();
        assertThat(reminders(briefing, first)).isEqualTo(1);
        assertThat(reminders(briefing, second)).isEqualTo(1);

        clock.setBerlin("2026-12-06T07:00");
        jobs.run();
        assertThat(reminders(briefing, first)).isEqualTo(1);
        confirm(briefing, first);

        clock.setBerlin("2026-12-07T07:00");
        jobs.run();
        jobs.run();
        assertThat(reminders(briefing, first)).isEqualTo(1);
        assertThat(reminders(briefing, second)).isEqualTo(2);

        clock.setBerlin("2026-12-08T07:00");
        jobs.run();
        assertThat(reminders(briefing, second)).isEqualTo(2);
    }

    @Test
    void managersGetOneOverdueAlertPerDayUntilEveryoneConfirmed() throws Exception {
        UUID briefing = publish(LocalDate.of(2026, 11, 27), null);

        clock.setBerlin("2026-11-28T07:00");
        jobs.run();
        jobs.run();
        assertThat(alerts(briefing)).isEqualTo(1);
        assertThat(openAlert(briefing, "count")).isEqualTo("2");
        assertThat(openAlert(briefing, "dueOn")).isEqualTo("2026-11-27");
        UUID alert = jdbc.queryForObject("""
                select id from admin_alerts where target_id = ? and resolved_at is null""", UUID.class, briefing);
        mvc.perform(post("/api/v1/alerts/{id}/read", alert)
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(hr, "HR_MANAGER", "EMPLOYEE")))
                .andExpect(status().isNoContent());
        // Team readers see the briefing, but the alert is for those who manage briefings.
        mvc.perform(post("/api/v1/alerts/{id}/read", alert)
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(status().isNotFound());

        confirm(briefing, first);
        clock.setBerlin("2026-11-29T07:00");
        jobs.run();
        assertThat(alerts(briefing)).isEqualTo(2);
        assertThat(openAlerts(briefing)).isEqualTo(1);
        assertThat(openAlert(briefing, "count")).isEqualTo("1");

        confirm(briefing, second);
        assertThat(openAlerts(briefing)).isZero();
        clock.setBerlin("2026-11-30T07:00");
        jobs.run();
        assertThat(alerts(briefing)).isEqualTo(2);
    }

    @Test
    void archivingOrMovingTheDueDateClosesTheAlert() throws Exception {
        UUID moved = publish(LocalDate.of(2026, 11, 27), null);
        UUID archived = publish(LocalDate.of(2026, 11, 27), null);
        clock.setBerlin("2026-11-28T07:00");
        jobs.run();
        assertThat(openAlerts(moved)).isEqualTo(1);
        assertThat(openAlerts(archived)).isEqualTo(1);

        mvc.perform(put("/api/v1/briefings/{id}/due-date", moved).header(HttpHeaders.AUTHORIZATION, manager())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("dueOn", "2026-12-04", "version", version(moved)))))
                .andExpect(status().isOk());
        manage(archived, "archive").andExpect(status().isOk());
        assertThat(openAlerts(moved)).isZero();
        assertThat(openAlerts(archived)).isZero();

        clock.setBerlin("2026-11-29T07:00");
        jobs.run();
        assertThat(alerts(moved)).isEqualTo(1);
        assertThat(alerts(archived)).isEqualTo(1);
    }

    @Test
    void aRepeatingBriefingGetsItsNextRoundOnceAndAnArchivedOneNone() throws Exception {
        UUID briefing = publish(LocalDate.of(2026, 12, 10), 12);
        UUID archived = publish(LocalDate.of(2026, 12, 10), 12);
        // Published a year ago, due two weeks after publishing.
        for (UUID id : List.of(briefing, archived)) {
            jdbc.update("update briefings set published_at = '2025-11-20T08:00:00Z', due_on = '2025-12-04' where id = ?",
                    id);
        }
        manage(archived, "archive").andExpect(status().isOk());

        jobs.run();
        jobs.run();

        List<Map<String, Object>> rounds = jdbc.queryForList("""
                select id, status, due_on, repeat_every_months from briefings where previous_briefing_id = ?""",
                briefing);
        assertThat(rounds).hasSize(1);
        Map<String, Object> round = rounds.getFirst();
        assertThat(round.get("status")).isEqualTo("PUBLISHED");
        assertThat(round.get("due_on").toString()).isEqualTo("2026-12-10");
        assertThat(round.get("repeat_every_months")).isEqualTo(12);
        UUID next = (UUID) round.get("id");
        assertThat(jdbc.queryForList("select employee_id from briefing_recipients where briefing_id = ?", UUID.class,
                next)).containsExactlyInAnyOrder(first.employeeId(), second.employeeId());
        assertThat(count("select count(*) from notifications where target_id = ? and type = 'BRIEFING_ASSIGNED'",
                next)).isEqualTo(2);
        assertThat(count("""
                select count(*) from audit_events where action = 'BRIEFING_NEXT_ROUND_CREATED' and entity_id = ?""",
                next)).isEqualTo(1);
        assertThat(count("select count(*) from briefings where previous_briefing_id = ?", archived)).isZero();
    }

    private UUID publish(LocalDate dueOn, Integer repeatEveryMonths) throws Exception {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("title", TestData.unique("Yearly safety instruction"));
        request.put("content", "Wear your helmet.");
        request.put("contactPerson", Map.of("name", "Site office"));
        request.put("audience", Map.of("type", "EMPLOYEES", "employeeIds",
                List.of(first.employeeId(), second.employeeId())));
        request.put("dueOn", dueOn.toString());
        if (repeatEveryMonths != null) {
            request.put("repeatEveryMonths", repeatEveryMonths);
        }
        String draft = mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, manager())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(json.readTree(draft).get("id").asString());
        manage(id, "publish").andExpect(status().isOk());
        return id;
    }

    private ResultActions manage(UUID briefing, String action) throws Exception {
        return mvc.perform(post("/api/v1/briefings/{id}/" + action, briefing)
                .header(HttpHeaders.AUTHORIZATION, manager()));
    }

    private void confirm(UUID briefing, Account account) throws Exception {
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", briefing)
                        .header(HttpHeaders.AUTHORIZATION, api.employee(account))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"answers\":[]}"))
                .andExpect(status().isOk());
    }

    private String manager() {
        return api.bearer(hr, "HR_MANAGER", "EMPLOYEE");
    }

    private long version(UUID briefing) {
        return jdbc.queryForObject("select version from briefings where id = ?", Long.class, briefing);
    }

    private int reminders(UUID briefing, Account account) {
        return count("""
                select count(*) from notifications
                where target_id = ? and employee_id = ? and type = 'BRIEFING_REMINDER'""", briefing,
                account.employeeId());
    }

    private int alerts(UUID briefing) {
        return count("select count(*) from admin_alerts where target_type = 'BRIEFING' and target_id = ?", briefing);
    }

    private int openAlerts(UUID briefing) {
        return count("""
                select count(*) from admin_alerts
                where target_type = 'BRIEFING' and target_id = ? and resolved_at is null""", briefing);
    }

    private String openAlert(UUID briefing, String param) {
        return jdbc.queryForObject("""
                select params ->> ? from admin_alerts
                where target_type = 'BRIEFING' and target_id = ? and resolved_at is null""", String.class, param,
                briefing);
    }
}
