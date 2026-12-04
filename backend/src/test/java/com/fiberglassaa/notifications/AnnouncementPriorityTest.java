package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.notifications.ExpoPushClient.Message;
import com.fiberglassaa.notifications.ExpoPushClient.Ticket;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

/** NORMAL announcements are only listed, IMPORTANT ones pushed silently and pinned, URGENT ones pushed with sound. */
@IntegrationTest
class AnnouncementPriorityTest {

    @MockitoBean
    ExpoPushClient expo;

    @Autowired
    PushDispatcher dispatcher;

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    Account hr;
    Account crew;
    UUID team;
    String pushToken;

    @BeforeEach
    void setUp() throws Exception {
        when(expo.enabled()).thenReturn(true);
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        crew = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, crew.employeeId());
        pushToken = "ExponentPushToken[" + crew.employeeNumber() + "]";
        mvc.perform(put("/api/v1/me/devices/{id}", TestData.unique("phone")).header(HttpHeaders.AUTHORIZATION, crewBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\",\"pushToken\":\"" + pushToken + "\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void aNormalAnnouncementIsListedWithoutAPushUntilSomeoneSendsAReminder() throws Exception {
        String id = publish("Canteen menu", "NORMAL");

        assertThat(silentFlags()).isEmpty();
        mvc.perform(get("/api/v1/me/notifications").param("priority", "NORMAL")
                        .header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].target.id").value(id))
                .andExpect(jsonPath("$.items[0].priority").value("NORMAL"))
                .andExpect(jsonPath("$.items[0].pinnedUntil").doesNotExist());
        mvc.perform(get("/api/v1/me/notifications").param("priority", "URGENT")
                        .header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(get("/api/v1/me/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.priority").value("NORMAL"));

        // A reminder is an explicit request to reach people, so it is pushed, without sound.
        mvc.perform(post("/api/v1/announcements/{id}/reminders", id).header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.remindedCount").value(1));
        assertThat(silentFlags()).containsExactly(true);
        assertThat(jdbc.queryForObject("select data ->> 'priority' from push_outbox where employee_id = ?",
                String.class, crew.employeeId())).isEqualTo("NORMAL");
    }

    @Test
    void anImportantAnnouncementIsPushedSilentlyAndPinnedForADay() throws Exception {
        // Without a priority it is IMPORTANT, as every announcement was before priorities existed.
        String id = publish("Winter tyre check", null);
        assertThat(silentFlags()).containsExactly(true);

        String published = JsonPath.read(mvc.perform(get("/api/v1/announcements/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(jsonPath("$.priority").value("IMPORTANT"))
                .andReturn().getResponse().getContentAsString(), "$.publishedAt");
        String pinned = mvc.perform(get("/api/v1/me/notifications").param("pinned", "true")
                        .header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].priority").value("IMPORTANT"))
                .andReturn().getResponse().getContentAsString();
        assertThat(Instant.parse(JsonPath.read(pinned, "$.items[0].pinnedUntil")))
                .isEqualTo(Instant.parse(published).plus(Duration.ofHours(24)));

        jdbc.update("update notifications set pinned_until = now() - interval '1 minute' where employee_id = ?",
                crew.employeeId());
        mvc.perform(get("/api/v1/me/notifications").param("pinned", "true")
                        .header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(0));
        mvc.perform(get("/api/v1/me/notifications").header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test
    void anUrgentAnnouncementIsPushedWithSoundAndListedUnreadForHome() throws Exception {
        String id = publish("Road closure", "URGENT");
        assertThat(silentFlags()).containsExactly(false);

        String unread = mvc.perform(get("/api/v1/me/notifications").param("priority", "URGENT")
                        .param("unreadOnly", "true").header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].target.id").value(id))
                .andExpect(jsonPath("$.items[0].pinnedUntil").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        mvc.perform(post("/api/v1/me/notifications/{id}/read", (String) JsonPath.read(unread, "$.items[0].id"))
                .header(HttpHeaders.AUTHORIZATION, crewBearer())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/me/notifications").param("priority", "URGENT")
                        .param("unreadOnly", "true").header(HttpHeaders.AUTHORIZATION, crewBearer()))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void onlyUrgentPushesPlayASoundAndSilentOnesUseTheQuietChannel() throws Exception {
        jdbc.update("delete from push_outbox");
        when(expo.send(anyList())).thenAnswer(call -> call.<List<Message>>getArgument(0).stream()
                .map(message -> new Ticket(true, "ticket-" + UUID.randomUUID(), null)).toList());
        String briefing = publish("Briefing", "IMPORTANT");
        publish("Gas leak at Lot 4", "URGENT");
        // A reminder of the IMPORTANT one goes out the same way, with its priority.
        mvc.perform(post("/api/v1/announcements/{id}/reminders", briefing)
                        .header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.remindedCount").value(1));

        dispatcher.dispatch();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Message>> sent = ArgumentCaptor.forClass(List.class);
        verify(expo).send(sent.capture());
        // body: sound, Android channel (absent = the app's default channel, which rings), data.priority
        List<String> pushes = sent.getValue().stream().filter(message -> message.to().equals(pushToken))
                .map(message -> message.body() + ": " + message.sound() + ", " + message.channelId() + ", "
                        + message.data().get("priority"))
                .toList();
        assertThat(pushes).containsExactlyInAnyOrder("Briefing: null, quiet, IMPORTANT",
                "Gas leak at Lot 4: default, null, URGENT", "Briefing: null, quiet, IMPORTANT");
        assertThat(sent.getValue()).allSatisfy(message -> assertThat(message.data())
                .containsKeys("notificationId", "screen", "id"));
    }

    @Test
    void anUnknownPriorityIsRefused() throws Exception {
        Map<String, Object> body = request("Test", null);
        body.put("priority", "CRITICAL");
        mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, hrBearer())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(get("/api/v1/me/notifications").param("priority", "CRITICAL")
                .header(HttpHeaders.AUTHORIZATION, crewBearer())).andExpect(status().isBadRequest());
    }

    /** Silent flags of the crew member's queued pushes, oldest first. */
    private List<Boolean> silentFlags() {
        return jdbc.queryForList("select silent from push_outbox where employee_id = ? order by created_at",
                Boolean.class, crew.employeeId());
    }

    private String publish(String title, String priority) throws Exception {
        String response = mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, hrBearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request(title, priority))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private Map<String, Object> request(String title, String priority) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("body", title);
        body.put("audience", "TEAMS");
        body.put("teamIds", List.of(team.toString()));
        if (priority != null) {
            body.put("priority", priority);
        }
        return body;
    }

    private String hrBearer() {
        return TestTokens.bearer(tokens.accessToken(hr.userId(), hr.employeeId(), "HR_MANAGER", "EMPLOYEE"));
    }

    private String crewBearer() {
        return TestTokens.bearer(tokens.accessToken(crew.userId(), crew.employeeId(), "EMPLOYEE"));
    }
}
