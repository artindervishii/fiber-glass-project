package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.AuthTestClient.Tokens;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Settings > Security: my sessions in the app and the dashboard, and signing them out. */
@IntegrationTest
class SignInSessionTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    AuthTestClient auth;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void eachSignInIsOneSessionThatKeepsItsStartAcrossRefreshes() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens phone = auth.login(account.email(), TestData.PASSWORD);
        Tokens browser = auth.dashboardLogin(account.email(), TestData.PASSWORD);
        jdbc.update("update refresh_tokens set issued_at = issued_at - interval '2 hours', "
                + "session_started_at = session_started_at - interval '2 hours' where user_id = ? "
                + "and client_type = 'MOBILE'", account.userId());

        List<Map<String, Object>> sessions = sessions(browser);
        assertThat(sessions).hasSize(2);
        assertThat(sessions.get(0)).containsEntry("clientType", "WEB").containsEntry("current", true)
                .containsEntry("deviceName", "Firefox on Windows");
        Map<String, Object> app = sessions.get(1);
        assertThat(app).containsEntry("clientType", "MOBILE").containsEntry("current", false)
                .containsEntry("deviceName", "Test phone");

        phone = auth.refresh(phone);
        Map<String, Object> refreshed = sessions(phone).getFirst();
        assertThat(refreshed).containsEntry("id", app.get("id")).containsEntry("current", true)
                .containsEntry("signedInAt", app.get("signedInAt"));
        assertThat(Instant.parse((String) refreshed.get("lastActiveAt")))
                .isAfter(Instant.parse((String) app.get("lastActiveAt")));
    }

    @Test
    void signingOutAPhoneEndsItsSessionAndItsPushRegistration() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens phone = auth.login(account.email(), TestData.PASSWORD);
        call(put("/api/v1/me/devices/{id}", phone.deviceId()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\"}"), phone)
                .andExpect(status().isNoContent());
        Tokens browser = auth.dashboardLogin(account.email(), TestData.PASSWORD);
        Object phoneSession = sessions(browser).get(1).get("id");

        call(delete("/api/v1/me/sessions/{id}", phoneSession), browser).andExpect(status().isNoContent());

        auth.refreshRaw(phone.refreshToken(), phone.deviceId()).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        assertThat(jdbc.queryForObject("select count(*) from push_devices where user_id = ?", Integer.class,
                account.userId())).isZero();
        assertThat(sessions(browser)).singleElement().satisfies(row -> assertThat(row).containsEntry("current", true));
        auth.refresh(browser);
    }

    @Test
    void anotherUsersSessionIsNotFoundAndStaysSignedIn() throws Exception {
        Account owner = data.account("EMPLOYEE");
        Tokens phone = auth.login(owner.email(), TestData.PASSWORD);
        Object session = sessions(phone).getFirst().get("id");
        Tokens stranger = auth.login(data.account("EMPLOYEE").email(), TestData.PASSWORD);

        call(delete("/api/v1/me/sessions/{id}", session), stranger).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        auth.refresh(phone);
    }

    @Test
    void signingOutTheOthersKeepsOnlyTheCurrentSession() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens phone = auth.login(account.email(), TestData.PASSWORD);
        Tokens laptop = auth.dashboardLogin(account.email(), TestData.PASSWORD);
        Tokens office = auth.dashboardLogin(account.email(), TestData.PASSWORD);
        assertThat(sessions(office)).hasSize(3);

        call(post("/api/v1/me/sessions/revoke-others"), office).andExpect(status().isNoContent());

        assertThat(sessions(office)).singleElement().satisfies(row -> assertThat(row).containsEntry("current", true));
        auth.refreshRaw(phone.refreshToken(), phone.deviceId()).andExpect(status().isUnauthorized());
        auth.refreshRaw(laptop.refreshToken(), laptop.deviceId()).andExpect(status().isUnauthorized());
        auth.refresh(office);
    }

    private List<Map<String, Object>> sessions(Tokens tokens) throws Exception {
        String body = call(get("/api/v1/me/sessions"), tokens).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = json.readValue(body, List.class);
        return rows;
    }

    private ResultActions call(AbstractMockHttpServletRequestBuilder<?> request, Tokens tokens) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, tokens.bearer()));
    }
}
