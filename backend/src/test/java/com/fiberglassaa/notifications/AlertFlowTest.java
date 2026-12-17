package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** The dashboard notification center: alerts follow the reader's review scope; read state is per reader. */
@IntegrationTest
class AlertFlowTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper json;

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    TransactionTemplate transactions;

    final Map<Account, String[]> roles = new HashMap<>();
    Account me;
    Account supervisor;
    Account otherSupervisor;
    Account hr;
    Account payroll;
    LocalDate monday;

    @BeforeEach
    void crew() {
        // Compliance alerts reach every holder of their global permission (supervisors read site reports), whichever
        // test class raised them. Clearing them leaves the fresh readers here only the alerts this class raises.
        jdbc.update("delete from admin_alerts where global_permission is not null");
        me = account("EMPLOYEE");
        supervisor = account("SUPERVISOR", "EMPLOYEE");
        otherSupervisor = account("SUPERVISOR", "EMPLOYEE");
        hr = account("HR_MANAGER", "EMPLOYEE");
        payroll = account("PAYROLL", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        data.supervisor(team, supervisor.employeeId());
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(otherTeam, payroll.employeeId());
        data.supervisor(otherTeam, otherSupervisor.employeeId());
        // A holiday region of their own: requested days contain no holidays.
        String region = "ZZ-" + Long.toHexString(System.nanoTime() & 0xfffff).toUpperCase();
        for (Account account : List.of(me, hr)) {
            jdbc.update("update employees set holiday_region = ? where id = ?", region, account.employeeId());
        }
        monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusWeeks(1);
        if (monday.plusDays(11).getYear() != monday.getYear()) {
            monday = monday.plusWeeks(2);
        }
    }

    @Test
    void aLeaveRequestAlertsReviewersInScopeUntilItIsDecided() throws Exception {
        String requestId = requestLeave(me, monday, monday.plusDays(1));
        UUID alertId = alertOf(requestId);

        perform(get("/api/v1/alerts"), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(alertId.toString()))
                .andExpect(jsonPath("$.items[0].type").value("LEAVE_REQUEST_SUBMITTED"))
                .andExpect(jsonPath("$.items[0].category").value("REQUESTS"))
                .andExpect(jsonPath("$.items[0].employee.id").value(me.employeeId().toString()))
                .andExpect(jsonPath("$.items[0].employee.employeeNumber").value(me.employeeNumber()))
                .andExpect(jsonPath("$.items[0].params.leaveType").value("ANNUAL"))
                .andExpect(jsonPath("$.items[0].params.startDate").value(monday.toString()))
                .andExpect(jsonPath("$.items[0].params.endDate").value(monday.plusDays(1).toString()))
                .andExpect(jsonPath("$.items[0].params.workingDays").value("2"))
                .andExpect(jsonPath("$.items[0].target.type").value("LEAVE_REQUEST"))
                .andExpect(jsonPath("$.items[0].target.id").value(requestId))
                .andExpect(jsonPath("$.items[0].target.date").doesNotExist())
                .andExpect(jsonPath("$.items[0].readAt").doesNotExist())
                .andExpect(jsonPath("$.items[0].resolvedAt").doesNotExist());
        assertThat(unread(supervisor)).isEqualTo(1);

        // Outside the scope: another team's supervisor, the employee themself, payroll without review rights.
        perform(get("/api/v1/alerts"), otherSupervisor).andExpect(jsonPath("$.totalItems").value(0));
        perform(get("/api/v1/alerts"), me).andExpect(jsonPath("$.totalItems").value(0));
        perform(get("/api/v1/alerts"), payroll).andExpect(jsonPath("$.totalItems").value(0));
        assertThat(unread(payroll)).isZero();
        perform(post("/api/v1/alerts/{id}/read", alertId), otherSupervisor).andExpect(status().isNotFound());
        perform(post("/api/v1/alerts/{id}/read", alertId), me).andExpect(status().isNotFound());

        // HR sees everyone's requests; reading it there leaves the supervisor's copy unread.
        perform(post("/api/v1/alerts/{id}/read", alertId), hr).andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isEqualTo(1);

        perform(post("/api/v1/alerts/{id}/read", alertId), supervisor).andExpect(status().isNoContent());
        perform(post("/api/v1/alerts/{id}/read", alertId), supervisor).andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isZero();
        perform(get("/api/v1/alerts"), supervisor).andExpect(jsonPath("$.items[0].readAt").exists());
        perform(get("/api/v1/alerts").param("unreadOnly", "true"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(0));
        perform(post("/api/v1/alerts/{id}/unread", alertId), supervisor).andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isEqualTo(1);
        perform(get("/api/v1/alerts"), supervisor).andExpect(jsonPath("$.items[0].readAt").doesNotExist());

        mvc.perform(post("/api/v1/leave-requests/{id}/approve", requestId)
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        assertThat(unread(supervisor)).isZero();
        perform(get("/api/v1/alerts"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].resolvedAt").exists());
        perform(get("/api/v1/alerts").param("includeResolved", "false"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    void reviewersNeverSeeAlertsAboutThemselves() throws Exception {
        String requestId = requestLeave(hr, monday, monday);
        UUID alertId = alertOf(requestId);

        perform(post("/api/v1/alerts/{id}/read", alertId), hr).andExpect(status().isNotFound());
        perform(post("/api/v1/alerts/{id}/unread", alertId), hr).andExpect(status().isNotFound());
        // Another reviewer with an all-employees scope does see it.
        Account otherHr = account("HR_MANAGER", "EMPLOYEE");
        perform(post("/api/v1/alerts/{id}/read", alertId), otherHr).andExpect(status().isNoContent());
        perform(post("/api/v1/alerts/{id}/read", UUID.randomUUID()), otherHr).andExpect(status().isNotFound());
    }

    @Test
    void attendanceAlertsResolveAndReadAllWorksPerCategory() throws Exception {
        LocalDate day = monday.minusWeeks(2);
        UUID session = UUID.randomUUID();
        publish(new MissedClockOutDetected(me.employeeId(), session, day));
        publish(new MissedClockOutDetected(me.employeeId(), session, day));
        UUID firstEvent = UUID.randomUUID();
        publish(new AttendanceSyncProblem(me.employeeId(), List.of(firstEvent, UUID.randomUUID())));
        String requestId = requestLeave(me, monday, monday);

        assertThat(unread(supervisor)).isEqualTo(3);
        perform(get("/api/v1/alerts").param("category", "ATTENDANCE"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].type").value("MISSED_CLOCK_OUT"))
                .andExpect(jsonPath("$.items[0].params.date").value(day.toString()))
                .andExpect(jsonPath("$.items[0].target.type").value("EMPLOYEE_DAY"))
                .andExpect(jsonPath("$.items[0].target.date").value(day.toString()))
                .andExpect(jsonPath("$.items[0].target.id").doesNotExist());
        perform(get("/api/v1/alerts").param("category", "SYSTEM"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].type").value("SYNC_PROBLEM"))
                .andExpect(jsonPath("$.items[0].params.count").value("2"))
                .andExpect(jsonPath("$.items[0].target.type").value("ATTENDANCE_EVENT"))
                .andExpect(jsonPath("$.items[0].target.id").value(firstEvent.toString()));
        perform(get("/api/v1/alerts").param("sort", "type,asc"), supervisor).andExpect(status().isBadRequest());

        perform(post("/api/v1/alerts/read-all").param("category", "REQUESTS"), supervisor)
                .andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isEqualTo(2);
        perform(post("/api/v1/alerts/read-all"), supervisor).andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isZero();
        perform(post("/api/v1/alerts/{id}/unread", alertOf(requestId)), supervisor).andExpect(status().isNoContent());
        assertThat(unread(supervisor)).isEqualTo(1);

        // Cancelling the request and approving a correction of the missed day close those matters.
        mvc.perform(post("/api/v1/me/leave-requests/{id}/cancel", requestId)
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk());
        publish(new TimeCorrectionDecided(UUID.randomUUID(), me.employeeId(), day, Decision.REJECTED, Instant.now(),
                supervisor.employeeId()));
        perform(get("/api/v1/alerts").param("category", "ATTENDANCE").param("includeResolved", "false"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1));
        publish(new TimeCorrectionDecided(UUID.randomUUID(), me.employeeId(), day, Decision.APPROVED, Instant.now(),
                supervisor.employeeId()));
        perform(get("/api/v1/alerts").param("includeResolved", "false"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].type").value("SYNC_PROBLEM"));
        assertThat(unread(supervisor)).isZero();

        // The same missed clock-out raised twice gave one alert.
        assertThat(jdbc.queryForObject("select count(*) from admin_alerts where source_key = ?", Integer.class,
                "MISSED_CLOCK_OUT:" + session)).isEqualTo(1);
    }

    @Test
    void alertsNeedASignIn() throws Exception {
        UUID any = UUID.randomUUID();
        mvc.perform(get("/api/v1/alerts")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/alerts/unread-count")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/alerts/{id}/read", any)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/alerts/{id}/unread", any)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/alerts/read-all")).andExpect(status().isUnauthorized());
    }

    private String requestLeave(Account account, LocalDate start, LocalDate end) throws Exception {
        String body = mvc.perform(post("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(account))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", start,
                                "endDate", end))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asString();
    }

    private UUID alertOf(String targetId) {
        return jdbc.queryForObject("select id from admin_alerts where target_id = ?", UUID.class,
                UUID.fromString(targetId));
    }

    private long unread(Account account) throws Exception {
        String body = perform(get("/api/v1/alerts/unread-count"), account)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("count").asLong();
    }

    private void publish(Object event) {
        transactions.executeWithoutResult(status -> events.publishEvent(event));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token(account)));
    }

    private Account account(String... accountRoles) {
        Account account = data.account(accountRoles);
        roles.put(account, accountRoles);
        return account;
    }

    private String token(Account account) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles.get(account)));
    }
}
