package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Sign-in rules from the company settings: lockout, minimum password length and the dashboard idle timeout. */
@IntegrationTest
class SignInPolicyTest {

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

    @AfterEach
    void restoreDefaults() {
        // The settings row is shared by every test.
        jdbc.update("""
                update company_settings set password_min_length = 8, lockout_attempts = 5, lockout_minutes = 15,
                web_idle_timeout_minutes = 720""");
    }

    @Test
    void theRulesAreCompanySettingsAndAbsentNumbersKeepTheirValue() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        Map<String, Object> settings = settings(admin)
                .andExpect(jsonPath("$.security.passwordMinLength").value(8))
                .andExpect(jsonPath("$.security.lockoutAttempts").value(5))
                .andExpect(jsonPath("$.security.lockoutMinutes").value(15))
                .andExpect(jsonPath("$.security.webIdleTimeoutMinutes").value(720))
                .andReturn().getResponse().getContentAsString().transform(this::map);
        @SuppressWarnings("unchecked")
        Map<String, Object> security = (Map<String, Object>) settings.get("security");
        security.putAll(Map.of("passwordMinLength", 12, "lockoutAttempts", 3, "lockoutMinutes", 5,
                "webIdleTimeoutMinutes", 20));
        Map<String, Object> saved = save(admin, settings).andExpect(status().isOk())
                .andExpect(jsonPath("$.security.passwordMinLength").value(12))
                .andExpect(jsonPath("$.security.lockoutAttempts").value(3))
                .andExpect(jsonPath("$.security.lockoutMinutes").value(5))
                .andExpect(jsonPath("$.security.webIdleTimeoutMinutes").value(20))
                .andReturn().getResponse().getContentAsString().transform(this::map);

        saved.put("security", Map.of("mfaRequirement", security.get("mfaRequirement")));
        saved = save(admin, saved).andExpect(status().isOk())
                .andExpect(jsonPath("$.security.passwordMinLength").value(12))
                .andExpect(jsonPath("$.security.webIdleTimeoutMinutes").value(20))
                .andReturn().getResponse().getContentAsString().transform(this::map);

        saved.put("security", Map.of("mfaRequirement", security.get("mfaRequirement"), "lockoutAttempts", 2,
                "passwordMinLength", 7));
        save(admin, saved).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void theLockFollowsTheConfiguredNumberOfAttempts() throws Exception {
        jdbc.update("update company_settings set lockout_attempts = 3");
        Account account = data.account("EMPLOYEE");
        List<String> codes = new ArrayList<>();
        for (int attempt = 0; attempt < 3; attempt++) {
            String body = auth.loginRaw(account.employeeNumber(), "wrong-password", "d", AuthTestClient.randomIp())
                    .andReturn().getResponse().getContentAsString();
            codes.add((String) map(body).get("code"));
        }
        assertThat(codes).containsExactly("AUTH_INVALID_CREDENTIALS", "AUTH_INVALID_CREDENTIALS",
                "AUTH_ACCOUNT_LOCKED");
        auth.loginRaw(account.employeeNumber(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isLocked());
    }

    @Test
    void newPasswordsNeedTheConfiguredLength() throws Exception {
        jdbc.update("update company_settings set password_min_length = 12");
        Account account = data.account("EMPLOYEE");
        Tokens tokens = auth.login(account.employeeNumber(), TestData.PASSWORD);

        changePassword(tokens, "Elevenchars").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("newPassword"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_SHORT"));
        changePassword(tokens, "Twelve-chars").andExpect(status().isNoContent());
    }

    @Test
    void anIdleDashboardSessionCannotBeRefreshedWhileTheAppsCan() throws Exception {
        Account account = data.account("EMPLOYEE", "HR_MANAGER");
        String browser = "browser-" + UUID.randomUUID();
        jdbc.update("update company_settings set web_idle_timeout_minutes = 30");
        Map<String, Object> web = map(webLogin(account, browser).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        Tokens app = auth.login(account.employeeNumber(), TestData.PASSWORD);

        // Refreshed 29 minutes ago: still within the 30-minute window, which slides with the refresh.
        backdate(account, 29);
        web = map(auth.refreshRaw((String) web.get("refreshToken"), browser).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());

        // Even a token issued under a longer window ends once the current window has passed.
        jdbc.update("update refresh_tokens set expires_at = now() + interval '12 hours' where user_id = ? "
                + "and revoked_at is null and client_type = 'WEB'", account.userId());
        backdate(account, 31);
        auth.refreshRaw((String) web.get("refreshToken"), browser).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.refreshRaw(app.refreshToken(), app.deviceId()).andExpect(status().isOk());
    }

    /** Moves the issue time of the account's current refresh tokens this many minutes into the past. */
    private void backdate(Account account, int minutes) {
        jdbc.update("update refresh_tokens set issued_at = now() - make_interval(mins => ?), "
                + "session_started_at = least(session_started_at, now() - make_interval(mins => ?)) "
                + "where user_id = ? and revoked_at is null", minutes, minutes, account.userId());
    }

    private ResultActions webLogin(Account account, String deviceId) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("login", account.email());
        body.put("password", TestData.PASSWORD);
        body.put("deviceId", deviceId);
        body.put("deviceName", "Firefox on Windows");
        body.put("clientType", "WEB");
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)).with(request -> {
                    request.setRemoteAddr(AuthTestClient.randomIp());
                    return request;
                }));
    }

    private ResultActions changePassword(Tokens tokens, String newPassword) throws Exception {
        return mvc.perform(post("/api/v1/auth/password").header(HttpHeaders.AUTHORIZATION, tokens.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(
                        Map.of("currentPassword", TestData.PASSWORD, "newPassword", newPassword))));
    }

    private ResultActions settings(Tokens admin) throws Exception {
        return mvc.perform(get("/api/v1/company-settings").header(HttpHeaders.AUTHORIZATION, admin.bearer()))
                .andExpect(status().isOk());
    }

    private ResultActions save(Tokens admin, Map<String, Object> settings) throws Exception {
        settings.remove("updatedAt");
        return mvc.perform(put("/api/v1/company-settings").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(settings)));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> map(String body) {
        return json.readValue(body, Map.class);
    }
}
