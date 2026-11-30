package com.fiberglassaa.common.security;

import static com.fiberglassaa.TestTokens.bearer;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class ApiSecurityTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestTokens tokens;

    @Test
    void missingTokenIsUnauthorizedProblemWithRequestReference() throws Exception {
        mvc.perform(get("/api/v1/me").header("X-Request-Id", "test-request-0001"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().string("X-Request-Id", "test-request-0001"))
                .andExpect(jsonPath("$.code").value("AUTH_TOKEN_INVALID"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.type").value("urn:fiberglass-aa:problem:auth-token-invalid"))
                .andExpect(jsonPath("$.reference").value("test-request-0001"))
                .andExpect(jsonPath("$.detail").doesNotExist())
                .andExpect(jsonPath("$.fieldErrors").isArray());
    }

    @Test
    void expiredTokenIsReportedAsExpired() throws Exception {
        Instant issued = Instant.now().minus(Duration.ofHours(1));
        String token = tokens.token(UUID.randomUUID(), UUID.randomUUID(), issued, issued.plus(Duration.ofMinutes(15)),
                "EMPLOYEE");
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_TOKEN_EXPIRED"));
    }

    @Test
    void tamperedTokenIsInvalid() throws Exception {
        String token = tokens.accessToken(UUID.randomUUID(), UUID.randomUUID(), "EMPLOYEE");
        String tampered = token.substring(0, token.length() - 4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, bearer(tampered)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_TOKEN_INVALID"));
    }

    @Test
    void authenticatedCallReachesTheService() throws Exception {
        String token = tokens.accessToken(UUID.randomUUID(), UUID.randomUUID(), "EMPLOYEE");
        // The token passed security; the service then finds no such employee.
        mvc.perform(get("/api/v1/me/attendance/status").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void loginIsPublicAndValidatesItsBody() throws Exception {
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"login\":\"\",\"password\":\"secret\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("login")))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("deviceId")))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'login')].code").value("REQUIRED"));
    }

    @Test
    void malformedJsonIsValidationFailure() throws Exception {
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"login\": "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void wrongTypeInBodyNamesTheField() throws Exception {
        String token = tokens.accessToken(UUID.randomUUID(), UUID.randomUUID(), "EMPLOYEE");
        mvc.perform(post("/api/v1/me/attendance/events/sync")
                        .header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"deviceId\":\"d1\",\"sentAt\":\"not-a-time\",\"events\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("sentAt"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
    }

    @Test
    void unknownPathIsNotFoundForAuthenticatedCaller() throws Exception {
        String token = tokens.accessToken(UUID.randomUUID(), UUID.randomUUID(), "EMPLOYEE");
        mvc.perform(get("/api/v1/does-not-exist").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void invalidPathVariableIsValidationFailure() throws Exception {
        String token = tokens.accessToken(UUID.randomUUID(), UUID.randomUUID(), "HR_MANAGER");
        mvc.perform(get("/api/v1/employees/not-a-uuid").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("employeeId"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
    }
}
