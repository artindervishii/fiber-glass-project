package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.identity.RolePermissionService;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** Drafts, scheduled announcements and their sending, the individual-employees audience and the audience preview. */
@IntegrationTest
class AnnouncementDraftsAndScheduleTest {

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

    @Autowired
    TransactionTemplate transactions;

    @Autowired
    AnnouncementSender sender;

    @Autowired
    RolePermissionService rolePermissions;

    Account hr;
    Account crew;
    UUID team;
    String customRole;

    @BeforeEach
    void setUp() {
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        crew = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, crew.employeeId());
    }

    /** The shared database keeps only the seeded roles. */
    @AfterEach
    void removeCustomRole() {
        if (customRole != null) {
            jdbc.update("delete from role_permissions where role_id = (select id from roles where code = ?)", customRole);
            jdbc.update("delete from roles where code = ?", customRole);
            rolePermissions.reload();
        }
    }

    @Test
    void aDraftIsSavedIncompleteEditedWithItsVersionAndThenSent() throws Exception {
        Map<String, Object> draft = request("Depot closed on 24 Dec");
        draft.remove("body");
        draft.put("teamIds", List.of());
        draft.put("status", "DRAFT");
        String created = call(post("/api/v1/announcements"), hrBearer(), draft).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.body").value(""))
                .andExpect(jsonPath("$.publishedAt").doesNotExist())
                .andExpect(jsonPath("$.recipientCount").value(0))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(created, "$.id");
        assertThat(notificationsOf(id)).isZero();

        Map<String, Object> edit = request("Depot closed from 12:00 on 24 Dec");
        edit.put("version", JsonPath.<Integer>read(created, "$.version"));
        String edited = call(put("/api/v1/announcements/{id}", id), hrBearer(), edit).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.recipientCount").value(1))
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Integer>read(edited, "$.version")).isGreaterThan(JsonPath.<Integer>read(created, "$.version"));
        // Someone else's copy from before that edit is refused.
        call(put("/api/v1/announcements/{id}", id), hrBearer(), edit).andExpect(status().isConflict());

        edit.put("version", JsonPath.<Integer>read(edited, "$.version"));
        edit.put("status", "SENT");
        call(put("/api/v1/announcements/{id}", id), hrBearer(), edit).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.publishedAt").isNotEmpty())
                .andExpect(jsonPath("$.title").value("Depot closed from 12:00 on 24 Dec"));
        assertThat(notificationsOf(id)).isEqualTo(1);

        // A sent announcement stays as it is.
        call(put("/api/v1/announcements/{id}", id), hrBearer(), edit).andExpect(status().isConflict());
        call(delete("/api/v1/announcements/{id}", id), hrBearer(), null).andExpect(status().isConflict());
        call(post("/api/v1/announcements/{id}/cancel", id), hrBearer(), null).andExpect(status().isConflict());
    }

    @Test
    void aDraftOrAScheduledAnnouncementCanBeDeleted() throws Exception {
        Map<String, Object> draft = request("Leftover draft");
        draft.put("status", "DRAFT");
        String id = id(call(post("/api/v1/announcements"), hrBearer(), draft).andExpect(status().isCreated()));
        call(post("/api/v1/announcements/{id}/reminders", id), hrBearer(), null).andExpect(status().isConflict());
        call(delete("/api/v1/announcements/{id}", id), hrBearer(), null).andExpect(status().isNoContent());
        call(get("/api/v1/announcements/{id}", id), hrBearer(), null).andExpect(status().isNotFound());

        Map<String, Object> scheduled = request("Scheduled, then dropped");
        scheduled.put("status", "SCHEDULED");
        scheduled.put("scheduledFor", Instant.now().plus(1, ChronoUnit.HOURS).toString());
        String other = id(call(post("/api/v1/announcements"), hrBearer(), scheduled).andExpect(status().isCreated()));
        call(delete("/api/v1/announcements/{id}", other), hrBearer(), null).andExpect(status().isNoContent());
        call(delete("/api/v1/announcements/{id}", UUID.randomUUID()), hrBearer(), null).andExpect(status().isNotFound());
    }

    @Test
    void theScheduleNeedsAFutureTimeAndOnlyScheduledOnesHaveOne() throws Exception {
        Map<String, Object> body = request("Tomorrow's briefing");
        body.put("status", "SCHEDULED");
        invalid(body, "scheduledFor", "REQUIRED");
        body.put("scheduledFor", Instant.now().minus(1, ChronoUnit.MINUTES).toString());
        invalid(body, "scheduledFor", "TOO_SMALL");
        body.put("status", "SENT");
        body.put("scheduledFor", Instant.now().plus(1, ChronoUnit.HOURS).toString());
        invalid(body, "scheduledFor", "NOT_ALLOWED");
        body.remove("scheduledFor");
        body.remove("body");
        invalid(body, "body", "REQUIRED");
    }

    @Test
    void aScheduledAnnouncementGoesOutWhenDueAndOnlyOnce() throws Exception {
        Instant at = Instant.now().plus(2, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
        Map<String, Object> body = request("Briefing at the depot");
        body.put("status", "SCHEDULED");
        body.put("scheduledFor", at.toString());
        body.put("priority", "URGENT");
        String created = call(post("/api/v1/announcements"), hrBearer(), body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SCHEDULED"))
                .andExpect(jsonPath("$.scheduledFor").value(at.toString()))
                .andExpect(jsonPath("$.recipientCount").value(1))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(created, "$.id");

        // Not due yet; an edit that leaves status and time out keeps the schedule.
        sender.sendDue();
        assertThat(notificationsOf(id)).isZero();
        Map<String, Object> edit = request("Briefing at the Leipzig depot");
        edit.put("priority", "URGENT");
        edit.put("version", JsonPath.<Integer>read(created, "$.version"));
        call(put("/api/v1/announcements/{id}", id), hrBearer(), edit).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SCHEDULED"))
                .andExpect(jsonPath("$.scheduledFor").value(at.toString()));

        jdbc.update("update announcements set scheduled_for = now() - interval '1 minute' where id = ?::uuid", id);
        sender.sendDue();
        sender.sendDue();

        assertThat(notificationsOf(id)).isEqualTo(1);
        call(get("/api/v1/announcements/{id}", id), hrBearer(), null)
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.title").value("Briefing at the Leipzig depot"))
                .andExpect(jsonPath("$.publishedAt").isNotEmpty())
                .andExpect(jsonPath("$.publishedBy.userId").value(hr.userId().toString()));
        call(get("/api/v1/me/notifications").param("priority", "URGENT"), crewBearer(), null)
                .andExpect(jsonPath("$.items[0].target.id").value(id));
        call(get("/api/v1/me/announcements/{id}", id), crewBearer(), null).andExpect(status().isOk());
    }

    @Test
    void theSenderSkipsAnAnnouncementSomeoneIsChangingAndSendsItAfterwards() throws Exception {
        Map<String, Object> body = request("Locked while edited");
        body.put("status", "SCHEDULED");
        body.put("scheduledFor", Instant.now().plus(1, ChronoUnit.HOURS).toString());
        String id = id(call(post("/api/v1/announcements"), hrBearer(), body).andExpect(status().isCreated()));
        jdbc.update("update announcements set scheduled_for = now() - interval '1 minute' where id = ?::uuid", id);

        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        Thread editor = new Thread(() -> transactions.executeWithoutResult(status -> {
            jdbc.queryForList("select id from announcements where id = ?::uuid for update", id);
            locked.countDown();
            try {
                assertThat(release.await(30, TimeUnit.SECONDS)).isTrue();
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(ex);
            }
        }));
        editor.start();
        assertThat(locked.await(30, TimeUnit.SECONDS)).isTrue();
        try {
            sender.sendDue();
            assertThat(statusOf(id)).isEqualTo("SCHEDULED");
        } finally {
            release.countDown();
            editor.join(30_000);
        }

        sender.sendDue();
        assertThat(statusOf(id)).isEqualTo("SENT");
        assertThat(notificationsOf(id)).isEqualTo(1);
    }

    @Test
    void cancellingAScheduledAnnouncementMakesItADraftAgain() throws Exception {
        Map<String, Object> body = request("Maybe later");
        body.put("status", "SCHEDULED");
        body.put("scheduledFor", Instant.now().plus(1, ChronoUnit.DAYS).toString());
        String id = id(call(post("/api/v1/announcements"), hrBearer(), body).andExpect(status().isCreated()));

        call(post("/api/v1/announcements/{id}/cancel", id), hrBearer(), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.scheduledFor").doesNotExist());
        call(post("/api/v1/announcements/{id}/cancel", id), hrBearer(), null).andExpect(status().isConflict());
        sender.sendDue();
        assertThat(notificationsOf(id)).isZero();
    }

    @Test
    void individualEmployeesAreReachedAndNobodyElse() throws Exception {
        Account chosen = data.account("EMPLOYEE");
        Account inactive = data.account(false, "EMPLOYEE");
        Map<String, Object> body = request("Timesheet week 46: please check Thursday");
        body.put("audience", "EMPLOYEES");
        body.remove("teamIds");
        body.put("employeeIds", List.of(chosen.employeeId().toString(), crew.employeeId().toString()));

        String id = id(call(post("/api/v1/announcements"), hrBearer(), body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.audience").value("EMPLOYEES"))
                .andExpect(jsonPath("$.employees.length()").value(2))
                .andExpect(jsonPath("$.teams.length()").value(0))
                .andExpect(jsonPath("$.recipientCount").value(2)));
        assertThat(notificationsOf(id)).isEqualTo(2);
        call(get("/api/v1/me/announcements/{id}", id), bearer(chosen, "EMPLOYEE"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.audience").value("EMPLOYEES"));
        call(get("/api/v1/me/announcements/{id}", id), bearer(data.account("EMPLOYEE"), "EMPLOYEE"), null)
                .andExpect(status().isNotFound());

        body.put("employeeIds", List.of(inactive.employeeId().toString()));
        invalid(body, "employeeIds", "NOT_ALLOWED");
        body.put("employeeIds", List.of(UUID.randomUUID().toString()));
        invalid(body, "employeeIds", "NOT_ALLOWED");
        body.put("employeeIds", List.of());
        invalid(body, "employeeIds", "REQUIRED");
        body.put("employeeIds", List.of(chosen.employeeId().toString()));
        body.put("teamIds", List.of(team.toString()));
        invalid(body, "teamIds", "NOT_ALLOWED");
    }

    @Test
    void aSupervisorWhoPublishesReachesOnlyTheirOwnTeams() throws Exception {
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        data.supervisor(team, supervisor.employeeId());
        Account outsider = data.account("EMPLOYEE");
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(otherTeam, outsider.employeeId());
        String bearer = bearer(supervisor, "SUPERVISOR", "EMPLOYEE", publisherRole());

        Map<String, Object> own = request("For my crew");
        call(post("/api/v1/announcements"), bearer, own).andExpect(status().isCreated());
        own.put("teamIds", List.of(otherTeam.toString()));
        call(post("/api/v1/announcements"), bearer, own).andExpect(status().isForbidden());
        own.put("audience", "ALL");
        own.remove("teamIds");
        call(post("/api/v1/announcements"), bearer, own).andExpect(status().isForbidden());
        own.put("audience", "EMPLOYEES");
        own.put("employeeIds", List.of(crew.employeeId().toString()));
        call(post("/api/v1/announcements"), bearer, own).andExpect(status().isCreated());
        own.put("employeeIds", List.of(crew.employeeId().toString(), outsider.employeeId().toString()));
        call(post("/api/v1/announcements"), bearer, own).andExpect(status().isForbidden());
        call(post("/api/v1/announcements/audience-preview"), bearer,
                Map.of("audience", "EMPLOYEES", "employeeIds", List.of(outsider.employeeId().toString())))
                .andExpect(status().isForbidden());

        // A draft to everybody, written by HR, is out of the supervisor's reach as well.
        Map<String, Object> companyWide = request("For everybody");
        companyWide.put("audience", "ALL");
        companyWide.remove("teamIds");
        companyWide.put("status", "DRAFT");
        String draft = id(call(post("/api/v1/announcements"), hrBearer(), companyWide).andExpect(status().isCreated()));
        call(delete("/api/v1/announcements/{id}", draft), bearer, null).andExpect(status().isForbidden());
        call(delete("/api/v1/announcements/{id}", draft), hrBearer(), null).andExpect(status().isNoContent());
    }

    @Test
    void thePreviewCountsRecipientsPhonesForPushAndWhoWasNotSeenToday() throws Exception {
        Account withPhone = data.account("EMPLOYEE");
        data.member(team, withPhone.employeeId());
        data.member(team, hr.employeeId());
        // Signed in to the app today, with push registered.
        AuthTestClient.Tokens app = auth.login(withPhone.email(), TestData.PASSWORD);
        mvc.perform(put("/api/v1/me/devices/{id}", app.deviceId())
                        .header(HttpHeaders.AUTHORIZATION, app.bearer()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\",\"pushToken\":\"ExponentPushToken["
                                + withPhone.employeeNumber() + "]\"}"))
                .andExpect(status().isNoContent());

        // The author (HR, also in the team) is not part of the audience.
        call(post("/api/v1/announcements/audience-preview"), hrBearer(),
                Map.of("audience", "TEAMS", "teamIds", List.of(team.toString())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipientCount").value(2))
                .andExpect(jsonPath("$.pushReachableCount").value(1))
                .andExpect(jsonPath("$.notSeenTodayCount").value(1));
        call(post("/api/v1/announcements/audience-preview"), hrBearer(), Map.of("audience", "TEAMS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipientCount").value(0));
        call(post("/api/v1/announcements/audience-preview"), bearer(crew, "EMPLOYEE"),
                Map.of("audience", "TEAMS", "teamIds", List.of(team.toString())))
                .andExpect(status().isForbidden());
    }

    private void invalid(Map<String, Object> body, String field, String code) throws Exception {
        call(post("/api/v1/announcements"), hrBearer(), body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field))
                .andExpect(jsonPath("$.fieldErrors[0].code").value(code));
    }

    private Map<String, Object> request(String title) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("body", "Details: " + title);
        body.put("audience", "TEAMS");
        body.put("teamIds", List.of(team.toString()));
        return body;
    }

    private ResultActions call(AbstractMockHttpServletRequestBuilder<?> request, String bearer,
                               @org.jspecify.annotations.Nullable Object body) throws Exception {
        request.header(HttpHeaders.AUTHORIZATION, bearer);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        }
        return mvc.perform(request);
    }

    private static String id(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
    }

    private int notificationsOf(String announcementId) {
        Integer count = jdbc.queryForObject("select count(*) from notifications where target_id = ?::uuid",
                Integer.class, announcementId);
        return count == null ? 0 : count;
    }

    private String statusOf(String announcementId) {
        return jdbc.queryForObject("select status from announcements where id = ?::uuid", String.class, announcementId);
    }

    /** A custom role that may publish announcements, next to the supervisor's team scope. */
    private String publisherRole() {
        customRole = TestData.unique("PUBLISHER").toUpperCase(java.util.Locale.ROOT).replace('-', '_');
        jdbc.update("insert into roles (code, name) values (?, ?)", customRole, customRole);
        jdbc.update("""
                insert into role_permissions (role_id, permission_id)
                select r.id, p.id from roles r, permissions p where r.code = ? and p.code = 'announcements.publish'""",
                customRole);
        rolePermissions.reload();
        return customRole;
    }

    private String hrBearer() {
        return bearer(hr, "HR_MANAGER", "EMPLOYEE");
    }

    private String crewBearer() {
        return bearer(crew, "EMPLOYEE");
    }

    private String bearer(Account account, String... roles) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }
}
