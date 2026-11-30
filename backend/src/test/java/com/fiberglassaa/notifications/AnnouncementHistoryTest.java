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
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

/** GET /announcements and /announcements/{id}: the publishers' history with recipient and read counts. */
@IntegrationTest
class AnnouncementHistoryTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    Account hr;
    Account reader;
    Account other;
    UUID team;

    @BeforeEach
    void setUp() {
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        reader = data.account("EMPLOYEE");
        other = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, reader.employeeId());
        data.member(team, other.employeeId());
    }

    @Test
    void showsAudienceTeamsAuthorAndHowManyRecipientsReadIt() throws Exception {
        String id = publish("Crew meeting", Map.of("audience", "TEAMS", "teamIds", List.of(team.toString()),
                "locationName", "Leipzig depot"));
        String notification = JsonPath.read(mvc.perform(get("/api/v1/me/notifications")
                        .header(HttpHeaders.AUTHORIZATION, bearer(reader, "EMPLOYEE")))
                .andReturn().getResponse().getContentAsString(), "$.items[0].id");
        mvc.perform(post("/api/v1/me/notifications/{id}/read", notification)
                .header(HttpHeaders.AUTHORIZATION, bearer(reader, "EMPLOYEE"))).andExpect(status().isNoContent());

        mvc.perform(get("/api/v1/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Crew meeting"))
                .andExpect(jsonPath("$.audience").value("TEAMS"))
                .andExpect(jsonPath("$.teams[0].id").value(team.toString()))
                .andExpect(jsonPath("$.publishedBy.userId").value(hr.userId().toString()))
                .andExpect(jsonPath("$.publishedBy.employeeId").value(hr.employeeId().toString()))
                .andExpect(jsonPath("$.publishedBy.name").value("Test " + hr.employeeNumber()))
                .andExpect(jsonPath("$.locationName").value("Leipzig depot"))
                .andExpect(jsonPath("$.recipientCount").value(2))
                .andExpect(jsonPath("$.readCount").value(1))
                .andExpect(jsonPath("$.eventStartsAt").doesNotExist());
    }

    @Test
    void listsNewestFirst() throws Exception {
        String older = publish("Older", Map.of("audience", "TEAMS", "teamIds", List.of(team.toString())));
        String newer = publish("Newer", Map.of("audience", "TEAMS", "teamIds", List.of(team.toString())));

        String body = mvc.perform(get("/api/v1/announcements").param("size", "100")
                        .header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        List<String> ids = JsonPath.read(body, "$.items[*].id");
        assertThat(ids).contains(older, newer);
        assertThat(ids.indexOf(newer)).isLessThan(ids.indexOf(older));
        List<String> publishedAt = JsonPath.read(body, "$.items[*].publishedAt");
        for (int i = 1; i < publishedAt.size(); i++) {
            assertThat(Instant.parse(publishedAt.get(i))).isBeforeOrEqualTo(Instant.parse(publishedAt.get(i - 1)));
        }
        assertThat(JsonPath.<List<Integer>>read(body, "$.items[?(@.id == '" + newer + "')].readCount")).containsExactly(0);
        mvc.perform(get("/api/v1/announcements").param("sort", "title")
                .header(HttpHeaders.AUTHORIZATION, hrBearer())).andExpect(status().isBadRequest());
    }

    @Test
    void onlyPublishersSeeTheHistory() throws Exception {
        String id = publish("Internal", Map.of("audience", "TEAMS", "teamIds", List.of(team.toString())));
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");

        for (String bearer : List.of(bearer(reader, "EMPLOYEE"), bearer(supervisor, "SUPERVISOR", "EMPLOYEE"))) {
            mvc.perform(get("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, bearer))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(get("/api/v1/announcements/{id}", id).header(HttpHeaders.AUTHORIZATION, bearer))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/v1/announcements")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/announcements/{id}", UUID.randomUUID()).header(HttpHeaders.AUTHORIZATION, hrBearer()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    private String publish(String title, Map<String, Object> fields) throws Exception {
        Map<String, Object> body = new java.util.LinkedHashMap<>(fields);
        body.put("title", title);
        body.put("body", "Details for " + title);
        String response = mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, hrBearer())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.id");
    }

    private String hrBearer() {
        return bearer(hr, "HR_MANAGER", "EMPLOYEE");
    }

    private String bearer(Account account, String... roles) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }
}
