package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.jayway.jsonpath.JsonPath;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Per-recipient delivery and read status of an announcement, read confirmations and reminders. */
@IntegrationTest
class AnnouncementReadReceiptsTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    AuthTestClient auth;

    @Autowired
    JdbcTemplate jdbc;

    final Map<Account, String[]> roles = new HashMap<>();
    Account hr;
    Account anna;
    Account ben;
    Account cleo;
    Account dora;
    Account eli;
    UUID team;

    @BeforeEach
    void setUp() {
        hr = account("HR_MANAGER", "EMPLOYEE");
        anna = account("EMPLOYEE");
        ben = account("EMPLOYEE");
        cleo = account("EMPLOYEE");
        dora = account("EMPLOYEE");
        eli = account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        for (Account member : List.of(anna, ben, cleo, dora, eli)) {
            data.member(team, member.employeeId());
        }
    }

    @Test
    void eachRecipientShowsHowFarTheAnnouncementGot() throws Exception {
        // Ben's app was last in contact an hour before publishing; Cleo never signed in to the app.
        auth.login(ben.employeeNumber(), TestData.PASSWORD);
        jdbc.update("update refresh_tokens set issued_at = issued_at - interval '1 hour', "
                + "session_started_at = session_started_at - interval '1 hour' where user_id = ?", ben.userId());
        String id = publish(true);
        auth.login(dora.employeeNumber(), TestData.PASSWORD);
        readNotification(eli);
        perform(post("/api/v1/me/announcements/{id}/confirm", id), anna).andExpect(status().isNoContent());
        String confirmedAt = jdbc.queryForObject("""
                select confirmed_at::text from announcement_confirmations
                where announcement_id = ?::uuid and employee_id = ?""", String.class, id, anna.employeeId());
        perform(post("/api/v1/me/announcements/{id}/confirm", id), anna).andExpect(status().isNoContent());

        String rows = fetch(get("/api/v1/announcements/{id}/recipients", id).param("size", "50"));
        assertThat(JsonPath.<Integer>read(rows, "$.totalItems")).isEqualTo(5);
        assertThat(JsonPath.<List<String>>read(rows, "$.items[*].team.id")).containsOnly(team.toString());
        assertThat(field(rows, anna, "status")).containsExactly("CONFIRMED");
        assertThat(field(rows, anna, "readAt")).hasSize(1);
        assertThat(field(rows, anna, "confirmedAt")).hasSize(1);
        assertThat(field(rows, eli, "status")).containsExactly("READ");
        assertThat(field(rows, dora, "status")).containsExactly("DELIVERED");
        assertThat(field(rows, dora, "lastAppContactAt")).hasSize(1);
        assertThat(field(rows, ben, "status")).containsExactly("WAITING");
        assertThat(field(rows, ben, "lastAppContactAt")).hasSize(1);
        assertThat(field(rows, cleo, "status")).containsExactly("WAITING");
        assertThat(field(rows, cleo, "lastAppContactAt")).isEmpty();
        assertThat(jdbc.queryForObject("""
                select confirmed_at::text from announcement_confirmations
                where announcement_id = ?::uuid and employee_id = ?""", String.class, id, anna.employeeId()))
                .as("a second confirmation keeps the first time").isEqualTo(confirmedAt);

        assertThat(JsonPath.<List<String>>read(fetch(get("/api/v1/announcements/{id}/recipients", id)
                .param("status", "WAITING")), "$.items[*].employee.id"))
                .containsExactlyInAnyOrder(ben.employeeId().toString(), cleo.employeeId().toString());
        assertThat(JsonPath.<Integer>read(fetch(get("/api/v1/announcements/{id}/recipients", id)
                .param("status", "READ", "CONFIRMED")), "$.totalItems")).isEqualTo(2);
        assertThat(JsonPath.<Integer>read(fetch(get("/api/v1/announcements/{id}/recipients", id)
                .param("teamId", UUID.randomUUID().toString())), "$.totalItems")).isZero();
        assertThat(JsonPath.<List<String>>read(fetch(get("/api/v1/announcements/{id}/recipients", id)
                .param("sort", "status,desc").param("size", "2")), "$.items[*].status"))
                .containsExactly("CONFIRMED", "READ");
        perform(get("/api/v1/announcements/{id}/recipients", id).param("sort", "publishedAt"), hr)
                .andExpect(status().isBadRequest());

        perform(get("/api/v1/announcements/{id}", id), hr).andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmationRequested").value(true))
                .andExpect(jsonPath("$.recipientCount").value(5))
                .andExpect(jsonPath("$.readCount").value(2))
                .andExpect(jsonPath("$.deliveredCount").value(3))
                .andExpect(jsonPath("$.confirmedCount").value(1))
                .andExpect(jsonPath("$.lastRemindedAt").doesNotExist());
        perform(get("/api/v1/me/announcements/{id}", id), anna).andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmationRequested").value(true))
                .andExpect(jsonPath("$.confirmedAt").exists())
                .andExpect(jsonPath("$.recipientCount").doesNotExist());
        perform(get("/api/v1/me/announcements/{id}", id), ben).andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedAt").doesNotExist());
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'ANNOUNCEMENT_CONFIRMED' and entity_id = ?::uuid""",
                Integer.class, id)).isEqualTo(1);
    }

    @Test
    void aReminderIsForActiveRecipientsWhoAreNotDoneYet() throws Exception {
        String confirmable = publish(true);
        perform(post("/api/v1/me/announcements/{id}/confirm", confirmable), anna).andExpect(status().isNoContent());
        readNotification(eli);
        jdbc.update("update employees set active = false, deactivated_at = now() where id = ?", cleo.employeeId());

        // Eli read it but did not confirm; Cleo left the company.
        perform(post("/api/v1/announcements/{id}/reminders", confirmable), hr).andExpect(status().isOk())
                .andExpect(jsonPath("$.remindedCount").value(3))
                .andExpect(jsonPath("$.remindedAt").exists());
        perform(get("/api/v1/announcements/{id}", confirmable), hr)
                .andExpect(jsonPath("$.lastRemindedAt").exists());
        assertThat(jdbc.queryForObject("""
                select details->>'remindedCount' from audit_events
                where action = 'ANNOUNCEMENT_REMINDER_SENT' and entity_id = ?::uuid""", String.class, confirmable))
                .isEqualTo("3");

        // Without a requested confirmation, reading it is enough.
        String plain = publish(false);
        readNotification(ben);
        perform(post("/api/v1/announcements/{id}/reminders", plain), hr).andExpect(status().isOk())
                .andExpect(jsonPath("$.remindedCount").value(3));
        perform(post("/api/v1/me/announcements/{id}/confirm", plain), anna).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void onlyPublishersSeeTheStatusAndOnlyRecipientsConfirm() throws Exception {
        String id = publish(true);
        Account supervisor = account("SUPERVISOR", "EMPLOYEE");

        for (Account outsider : List.of(anna, supervisor)) {
            perform(get("/api/v1/announcements/{id}/recipients", id), outsider).andExpect(status().isForbidden());
            perform(post("/api/v1/announcements/{id}/reminders", id), outsider).andExpect(status().isForbidden());
        }
        perform(get("/api/v1/announcements/{id}/recipients", UUID.randomUUID()), hr).andExpect(status().isNotFound());
        perform(post("/api/v1/announcements/{id}/reminders", UUID.randomUUID()), hr).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/announcements/{id}/recipients", id)).andExpect(status().isUnauthorized());
        // The author is not part of the audience.
        perform(post("/api/v1/me/announcements/{id}/confirm", id), hr).andExpect(status().isNotFound());
        perform(post("/api/v1/me/announcements/{id}/confirm", id), supervisor).andExpect(status().isNotFound());
    }

    private List<Object> field(String rows, Account account, String field) {
        return JsonPath.read(rows, "$.items[?(@.employee.id == '" + account.employeeId() + "')]." + field);
    }

    private void readNotification(Account account) throws Exception {
        String list = perform(get("/api/v1/me/notifications"), account).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        perform(post("/api/v1/me/notifications/{id}/read", JsonPath.<String>read(list, "$.items[0].id")), account)
                .andExpect(status().isNoContent());
    }

    private String publish(boolean confirmationRequested) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("audience", "TEAMS");
        body.put("teamIds", List.of(team.toString()));
        body.put("title", "Winter tyre check");
        body.put("body", "All vans need winter tyres by Tuesday.");
        if (confirmationRequested) {
            body.put("confirmationRequested", true);
        }
        String response = perform(post("/api/v1/announcements").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)), hr)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.confirmationRequested").value(confirmationRequested))
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private String fetch(MockHttpServletRequestBuilder request) throws Exception {
        return perform(request, hr).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION,
                TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles.get(account)))));
    }

    private Account account(String... accountRoles) {
        Account account = data.account(accountRoles);
        roles.put(account, accountRoles);
        return account;
    }
}
