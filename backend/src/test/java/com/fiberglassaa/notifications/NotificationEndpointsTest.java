package com.fiberglassaa.notifications;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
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
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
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
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** Notification centre, event handling, device registration and announcements (push is off in tests). */
@IntegrationTest
class NotificationEndpointsTest {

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

    @Autowired
    AuthTestClient auth;

    Account me;
    Account colleague;

    @BeforeEach
    void people() {
        me = data.account("EMPLOYEE");
        colleague = data.account("EMPLOYEE");
    }

    @Test
    void eventsBecomeNotificationsOfTheRightEmployeeOnce() throws Exception {
        UUID session = UUID.randomUUID();
        UUID correction = UUID.randomUUID();
        LocalDate day = LocalDate.parse("2026-11-26");
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        publish(new MissedClockOutDetected(me.employeeId(), session, day));
        publish(new MissedClockOutDetected(me.employeeId(), session, day));
        publish(new TimeCorrectionDecided(correction, me.employeeId(), LocalDate.parse("2026-11-10"), Decision.APPROVED,
                Instant.now(), supervisor.employeeId()));
        publish(new AttendanceSyncProblem(me.employeeId(), List.of(UUID.randomUUID(), UUID.randomUUID())));
        publish(new AttendanceSyncProblem(me.employeeId(), List.of()));

        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                // Newest first.
                .andExpect(jsonPath("$.items[0].type").value("SYNC_PROBLEM"))
                .andExpect(jsonPath("$.items[0].params.count").value("2"))
                .andExpect(jsonPath("$.items[0].target.screen").value("HOME"))
                .andExpect(jsonPath("$.items[1].type").value("CORRECTION_APPROVED"))
                .andExpect(jsonPath("$.items[1].params.date").value("2026-11-10"))
                .andExpect(jsonPath("$.items[1].params.reviewerName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.items[1].params.length()").value(2))
                .andExpect(jsonPath("$.items[1].target.screen").value("TIME_CORRECTION"))
                .andExpect(jsonPath("$.items[1].target.id").value(correction.toString()))
                .andExpect(jsonPath("$.items[2].type").value("MISSED_CLOCK_OUT"))
                .andExpect(jsonPath("$.items[2].params.date").value("2026-11-26"))
                .andExpect(jsonPath("$.items[2].target.screen").value("DAY"))
                .andExpect(jsonPath("$.items[2].target.date").value("2026-11-26"))
                .andExpect(jsonPath("$.items[2].readAt").doesNotExist())
                .andExpect(jsonPath("$.items[2].title").doesNotExist());
        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(colleague)))
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    void aCorrectionDecidedBySomeoneWithoutEmployeeRecordHasNoReviewerName() throws Exception {
        UUID correction = UUID.randomUUID();

        publish(new TimeCorrectionDecided(correction, me.employeeId(), LocalDate.parse("2026-11-12"), Decision.REJECTED,
                Instant.now(), null));

        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.items[0].type").value("CORRECTION_REJECTED"))
                .andExpect(jsonPath("$.items[0].params.date").value("2026-11-12"))
                .andExpect(jsonPath("$.items[0].params.reviewerName").doesNotExist())
                .andExpect(jsonPath("$.items[0].target.id").value(correction.toString()));
    }

    @Test
    void leaveDecisionNotifiesTheEmployeeWithTheDetailsForTheApp() throws Exception {
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        data.supervisor(team, supervisor.employeeId());
        jdbc.update("update employees set holiday_region = 'ZY-NO' where id = ?", me.employeeId());
        LocalDate monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .plusWeeks(1);
        String leave = id(mvc.perform(post("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(me))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(1)))))
                .andExpect(status().isCreated()));

        mvc.perform(post("/api/v1/leave-requests/{id}/reject", leave)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.accessToken(supervisor.userId(),
                                supervisor.employeeId(), "SUPERVISOR", "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"response\":\"Not that week.\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].type").value("LEAVE_REJECTED"))
                .andExpect(jsonPath("$.items[0].params.leaveType").value("ANNUAL"))
                .andExpect(jsonPath("$.items[0].params.startDate").value(monday.toString()))
                .andExpect(jsonPath("$.items[0].params.endDate").value(monday.plusDays(1).toString()))
                .andExpect(jsonPath("$.items[0].params.workingDays").value("2"))
                .andExpect(jsonPath("$.items[0].params.reviewerName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.items[0].params.length()").value(5))
                .andExpect(jsonPath("$.items[0].target.screen").value("LEAVE_REQUEST"))
                .andExpect(jsonPath("$.items[0].target.id").value(leave));
    }

    @Test
    void readUnreadAndReadAllWorkOnOwnNotificationsOnly() throws Exception {
        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-24")));
        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-25")));
        publish(new MissedClockOutDetected(colleague.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-25")));
        List<String> ids = jdbc.queryForList("select id::text from notifications where employee_id = ? order by created_at",
                String.class, me.employeeId());
        String foreign = jdbc.queryForObject("select id::text from notifications where employee_id = ?", String.class,
                colleague.employeeId());

        unreadCount(me).andExpect(jsonPath("$.count").value(2));
        mvc.perform(post("/api/v1/me/notifications/{id}/read", ids.get(0)).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNoContent());
        unreadCount(me).andExpect(jsonPath("$.count").value(1));
        mvc.perform(get("/api/v1/me/notifications").param("unreadOnly", "true").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(ids.get(1)));
        mvc.perform(get("/api/v1/me/notifications/{id}", ids.get(0)).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readAt").exists());
        // Undo of "marked as read".
        mvc.perform(post("/api/v1/me/notifications/{id}/unread", ids.get(0)).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNoContent());
        unreadCount(me).andExpect(jsonPath("$.count").value(2));
        mvc.perform(post("/api/v1/me/notifications/read-all").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNoContent());
        unreadCount(me).andExpect(jsonPath("$.count").value(0));

        // The colleague's notification is untouched and invisible to me.
        unreadCount(colleague).andExpect(jsonPath("$.count").value(1));
        mvc.perform(get("/api/v1/me/notifications/{id}", foreign).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/me/notifications/{id}/read", foreign).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/me/notifications/{id}/unread", foreign).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/notifications").param("sort", "employeeId,asc")
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/me/notifications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/me/notifications/unread-count")).andExpect(status().isUnauthorized());
    }

    @Test
    void aDeviceBelongsToOneUserAndATokenToOneDevice() throws Exception {
        String token = "ExponentPushToken[abcdefghijklmnop0123]";
        String phone = TestData.unique("phone");
        String tablet = TestData.unique("tablet");

        registerDevice(me, phone, token).andExpect(status().isNoContent());
        registerDevice(me, phone, token).andExpect(status().isNoContent());
        assertThat(devices(me)).containsExactly(phone);
        // The phone changes hands: the registration moves to the colleague, even before they allow pushes.
        registerDevice(colleague, phone, null).andExpect(status().isNoContent());
        assertThat(devices(me)).isEmpty();
        assertThat(devices(colleague)).containsExactly(phone);
        assertThat(jdbc.queryForObject("select push_token from push_devices where device_id = ?", String.class, phone))
                .isNull();

        // The same token showing up on another device (app reinstalled) leaves the old device.
        registerDevice(colleague, phone, token).andExpect(status().isNoContent());
        registerDevice(me, tablet, token).andExpect(status().isNoContent());
        assertThat(devices(colleague)).isEmpty();
        assertThat(devices(me)).containsExactly(tablet);

        registerDevice(me, tablet, "not-a-token")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("pushToken"));
        // Deleting is owner-only: the colleague can't remove my tablet.
        mvc.perform(delete("/api/v1/me/devices/{id}", tablet).header(HttpHeaders.AUTHORIZATION, token(colleague)))
                .andExpect(status().isNoContent());
        assertThat(devices(me)).containsExactly(tablet);
        mvc.perform(delete("/api/v1/me/devices/{id}", tablet).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isNoContent());
        assertThat(devices(me)).isEmpty();
        mvc.perform(put("/api/v1/me/devices/{id}", phone).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"platform\":\"IOS\",\"appVersion\":\"1.0.0\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void aDisabledAccountLosesItsPushRegistrationsAPasswordResetDoesNot() throws Exception {
        String myPhone = TestData.unique("phone");
        String colleaguePhone = TestData.unique("phone");
        registerDevice(me, myPhone, "ExponentPushToken[revoked" + myPhone.substring(6) + "]")
                .andExpect(status().isNoContent());
        registerDevice(colleague, colleaguePhone, null).andExpect(status().isNoContent());

        publish(new UserSessionsRevoked(me.userId(), SessionRevocationReason.PASSWORD_RESET));
        assertThat(devices(me)).containsExactly(myPhone);

        publish(new UserSessionsRevoked(me.userId(), SessionRevocationReason.ACCOUNT_DISABLED));
        assertThat(devices(me)).isEmpty();
        assertThat(devices(colleague)).containsExactly(colleaguePhone);
    }

    @Test
    void loggingOutOnADeviceEndsItsPushRegistration() throws Exception {
        AuthTestClient.Tokens session = auth.login(me.email(), TestData.PASSWORD);
        registerDevice(me, session.deviceId(), "ExponentPushToken[logout00000000000001]").andExpect(status().isNoContent());
        String otherPhone = TestData.unique("phone");
        registerDevice(me, otherPhone, "ExponentPushToken[logout00000000000002]").andExpect(status().isNoContent());

        mvc.perform(post("/api/v1/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + session.refreshToken() + "\"}"))
                .andExpect(status().isNoContent());

        assertThat(devices(me)).containsExactly(otherPhone);
    }

    @Test
    void companyAnnouncementReachesEveryActiveEmployeeButTheAuthor() throws Exception {
        Account hr = data.account("HR_MANAGER", "EMPLOYEE");
        jdbc.update("update employees set job_title = 'HR Manager' where id = ?", hr.employeeId());
        Account inactive = data.account(false, "EMPLOYEE");
        String body = json.writeValueAsString(Map.of("title", "Winter safety briefing",
                "body", "All crews attend the briefing.", "audience", "ALL",
                "eventStartsAt", "2026-11-30T05:45:00Z", "eventEndsAt", "2026-11-30T06:30:00Z",
                "locationName", "Leipzig depot", "locationAddress", "Torgauer Straße 231, 04347 Leipzig"));

        String id = id(mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER", "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.audience").value("ALL"))
                .andExpect(jsonPath("$.teams.length()").value(0))
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.publishedBy.name").value("Test " + hr.employeeNumber()))
                .andExpect(jsonPath("$.publishedBy.jobTitle").value("HR Manager"))
                .andExpect(jsonPath("$.recipientCount").isNumber()));

        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.items[0].type").value("ANNOUNCEMENT"))
                .andExpect(jsonPath("$.items[0].title").value("Winter safety briefing"))
                .andExpect(jsonPath("$.items[0].body").value("All crews attend the briefing."))
                .andExpect(jsonPath("$.items[0].params").isEmpty())
                .andExpect(jsonPath("$.items[0].target.screen").value("ANNOUNCEMENT"))
                .andExpect(jsonPath("$.items[0].target.id").value(id));
        mvc.perform(get("/api/v1/me/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedByName").value("Test " + hr.employeeNumber()))
                .andExpect(jsonPath("$.publishedByJobTitle").value("HR Manager"))
                .andExpect(jsonPath("$.locationAddress").value("Torgauer Straße 231, 04347 Leipzig"))
                .andExpect(jsonPath("$.recipientCount").doesNotExist());
        mvc.perform(get("/api/v1/me/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, token(inactive)))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select count(*) from notifications where target_id = ?::uuid and employee_id = ?",
                Integer.class, id, hr.employeeId())).isZero();
    }

    @Test
    void teamUpdatesReachOnlyTheTeamsMembers() throws Exception {
        Account hr = data.account("HR_MANAGER");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        String request = json.writeValueAsString(Map.of("title", "Lot 4 starts Monday", "body", "Bring the splicing kit.",
                "audience", "TEAMS", "teamIds", List.of(team)));

        String id = id(mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.teams[0].id").value(team.toString()))
                .andExpect(jsonPath("$.recipientCount").value(1)));

        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.items[0].type").value("TEAM_UPDATE"))
                .andExpect(jsonPath("$.items[0].target.id").value(id));
        mvc.perform(get("/api/v1/me/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, token(colleague)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, token(colleague)))
                .andExpect(jsonPath("$.items[*].target.id", not(hasItem(id))));

        announce(hr, Map.of("title", "x", "body", "y", "audience", "TEAMS"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("teamIds"));
        announce(hr, Map.of("title", "x", "body", "y", "audience", "TEAMS", "teamIds", List.of(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        // A team without members would reach nobody.
        announce(hr, Map.of("title", "x", "body", "y", "audience", "TEAMS",
                "teamIds", List.of(team, data.team(TestData.unique("Empty crew"), true))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("teamIds"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        announce(hr, Map.of("title", "x", "body", "y", "audience", "ALL", "teamIds", List.of(team)))
                .andExpect(status().isBadRequest());
        announce(hr, Map.of("title", "x", "body", "y", "audience", "TEAMS", "teamIds", List.of(team),
                "eventEndsAt", "2026-11-30T06:30:00Z"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("eventEndsAt"));
        mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, token(me))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isForbidden());
    }

    private void publish(Object event) {
        transactions.executeWithoutResult(status -> events.publishEvent(event));
    }

    private ResultActions unreadCount(Account account) throws Exception {
        return mvc.perform(get("/api/v1/me/notifications/unread-count").header(HttpHeaders.AUTHORIZATION, token(account)));
    }

    private ResultActions registerDevice(Account account, String deviceId, String pushToken) throws Exception {
        String tokenPart = pushToken == null ? "" : ",\"pushToken\":\"" + pushToken + "\"";
        return mvc.perform(put("/api/v1/me/devices/{id}", deviceId).header(HttpHeaders.AUTHORIZATION, token(account))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\"" + tokenPart + "}"));
    }

    private ResultActions announce(Account account, Map<String, Object> request) throws Exception {
        return mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, token(account, "HR_MANAGER"))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)));
    }

    private List<String> devices(Account account) {
        return jdbc.queryForList("select device_id from push_devices where user_id = ? order by device_id", String.class,
                account.userId());
    }

    private String token(Account account, String... roles) {
        return bearer(tokens.accessToken(account.userId(), account.employeeId(),
                roles.length == 0 ? new String[] {"EMPLOYEE"} : roles));
    }

    private String id(ResultActions result) throws Exception {
        return (String) json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class).get("id");
    }
}
