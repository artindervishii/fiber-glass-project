package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Browser sessions (clientType WEB) get the app.auth.web lifetimes; without the field nothing changes for the app. */
@IntegrationTest
class WebSessionTest {

    private static final Duration APP_ACCESS = Duration.ofMinutes(15);
    private static final Duration APP_REFRESH = Duration.ofDays(30);
    /** The company's default dashboard inactivity window. */
    private static final Duration WEB_WINDOW = Duration.ofHours(12);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    WebSessionProperties web;

    @Test
    void webLoginAndItsRefreshesGetTheBrowserLifetimes() throws Exception {
        Account admin = data.account("EMPLOYEE", "HR_MANAGER");
        String deviceId = "browser-" + UUID.randomUUID();

        Map<?, ?> login = body(login(admin, deviceId, "WEB").andExpect(status().isOk()));
        assertExpiries(login, web.accessTokenTtl(), WEB_WINDOW);

        Map<?, ?> refreshed = body(refresh((String) login.get("refreshToken"), deviceId).andExpect(status().isOk()));
        assertExpiries(refreshed, web.accessTokenTtl(), WEB_WINDOW);
        assertThat(jdbc.queryForList("select client_type from refresh_tokens where user_id = ?", String.class,
                admin.userId())).hasSize(2).containsOnly("WEB");
    }

    @Test
    void withoutClientTypeTheAppKeepsItsLifetimes() throws Exception {
        Account employee = data.account("EMPLOYEE");
        String deviceId = UUID.randomUUID().toString();

        Map<?, ?> login = body(login(employee, deviceId, null).andExpect(status().isOk()));
        assertExpiries(login, APP_ACCESS, APP_REFRESH);
        Map<?, ?> refreshed = body(refresh((String) login.get("refreshToken"), deviceId).andExpect(status().isOk()));
        assertExpiries(refreshed, APP_ACCESS, APP_REFRESH);

        Map<?, ?> explicit = body(login(employee, UUID.randomUUID().toString(), "MOBILE").andExpect(status().isOk()));
        assertExpiries(explicit, APP_ACCESS, APP_REFRESH);
        assertThat(jdbc.queryForList("select distinct client_type from refresh_tokens where user_id = ?",
                String.class, employee.userId())).containsExactly("MOBILE");
    }

    @Test
    void anUnknownClientTypeIsAValidationError() throws Exception {
        Account employee = data.account("EMPLOYEE");

        login(employee, UUID.randomUUID().toString(), "DESKTOP")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void theShippedBrowserLifetimesAreShorterThanTheAppsOnes() {
        Integer window = jdbc.queryForObject("select web_idle_timeout_minutes from company_settings", Integer.class);
        assertThat(Duration.ofMinutes(window == null ? 0 : window)).isEqualTo(WEB_WINDOW).isLessThan(APP_REFRESH);
        assertThat(web.accessTokenTtl()).isLessThanOrEqualTo(APP_ACCESS);
    }

    private ResultActions login(Account account, String deviceId, @Nullable String clientType) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("login", account.email());
        body.put("password", TestData.PASSWORD);
        body.put("deviceId", deviceId);
        body.put("deviceName", "Firefox on Windows");
        if (clientType != null) {
            body.put("clientType", clientType);
        }
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)).with(request -> {
                    request.setRemoteAddr(AuthTestClient.randomIp());
                    return request;
                }));
    }

    private ResultActions refresh(String refreshToken, String deviceId) throws Exception {
        return mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("refreshToken", refreshToken, "deviceId", deviceId))));
    }

    private Map<?, ?> body(ResultActions result) throws Exception {
        return json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
    }

    private static void assertExpiries(Map<?, ?> tokens, Duration access, Duration refresh) {
        Instant now = Instant.now();
        assertThat(Instant.parse((String) tokens.get("accessTokenExpiresAt")))
                .isCloseTo(now.plus(access), within(1, ChronoUnit.MINUTES));
        assertThat(Instant.parse((String) tokens.get("refreshTokenExpiresAt")))
                .isCloseTo(now.plus(refresh), within(1, ChronoUnit.MINUTES));
    }
}
