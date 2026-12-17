package com.fiberglassaa.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/**
 * The emailed-link endpoints' budget per client address. The throttle counts whole clock minutes, so this runs on the
 * movable clock, which stands still during a test: every request falls into one window, whenever the test runs.
 */
class PasswordLinkThrottleTest extends AttendanceIntegrationTestBase {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    AuthTestClient auth;

    @Test
    void theEmailedLinkEndpointsHaveAClientBudgetOfTheirOwn() throws Exception {
        String ip = AuthTestClient.randomIp();
        for (int i = 0; i < 10; i++) {
            postJson("/api/v1/auth/password/forgot", Map.of("login", "nobody-" + i + "@example.test"), ip)
                    .andExpect(status().isAccepted());
        }
        postJson("/api/v1/auth/password/forgot", Map.of("login", "nobody@example.test"), ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(header().exists("Retry-After"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", "x".repeat(43)), ip)
                .andExpect(status().isTooManyRequests());
        // Logins from the same address keep their own budget.
        Account account = data.account("EMPLOYEE");
        auth.loginRaw(account.email(), TestData.PASSWORD, "d", ip).andExpect(status().isOk());
    }

    private ResultActions postJson(String path, Map<String, ?> body, String clientIp) throws Exception {
        return mvc.perform(post(path)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))
                .with(request -> {
                    request.setRemoteAddr(clientIp);
                    return request;
                }));
    }
}
