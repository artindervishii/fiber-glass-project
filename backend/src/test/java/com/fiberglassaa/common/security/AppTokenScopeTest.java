package com.fiberglassaa.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.AuthTestClient.Tokens;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceTestClient;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/**
 * A session of the employee app reaches only /auth, /me and document content, whatever its roles: an admin's
 * password alone, without the dashboard's two-step sign-in, opens no management endpoint.
 */
@IntegrationTest
class AppTokenScopeTest {

    private static final List<String> MANAGEMENT = List.of("/api/v1/employees", "/api/v1/company-settings",
            "/api/v1/reports/definitions", "/api/v1/audit-events");
    private static final byte[] PDF = "%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
            .getBytes(StandardCharsets.US_ASCII);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    AuthTestClient auth;

    @Autowired
    JwtEncoder encoder;

    @Autowired
    AppSecurityProperties properties;

    @Test
    void anAdminSignedInThroughTheAppReachesNoManagementEndpoint() throws Exception {
        Account admin = data.account("SUPER_ADMIN");
        Tokens app = auth.login(admin.email(), TestData.PASSWORD);
        Tokens dashboard = auth.dashboardLogin(admin.email(), TestData.PASSWORD);

        for (String path : MANAGEMENT) {
            call(get(path), app.bearer()).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            call(get(path), dashboard.bearer()).andExpect(status().isOk());
        }
        call(post("/api/v1/employees").contentType(MediaType.APPLICATION_JSON).content("{}"), app.bearer())
                .andExpect(status().isForbidden());
        // A refresh keeps the client the session signed in with.
        call(get("/api/v1/employees"), auth.refresh(app).bearer()).andExpect(status().isForbidden());
        call(get("/api/v1/employees"), auth.refresh(dashboard).bearer()).andExpect(status().isOk());
    }

    @Test
    void theAppKeepsSelfServiceSyncAndItsOwnDocuments() throws Exception {
        Account employee = data.account("EMPLOYEE");
        String app = auth.login(employee.employeeNumber(), TestData.PASSWORD).bearer();

        call(get("/api/v1/me"), app).andExpect(status().isOk());
        Map<String, Object> sync = Map.of("deviceId", "phone-1", "sentAt", Instant.now().toString(), "events",
                List.of(AttendanceTestClient.event(AttendanceEventType.BREAK_START, Instant.now())));
        call(post("/api/v1/me/attendance/events/sync").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(sync)), app)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results.length()").value(1));
        String uploaded = call(multipart("/api/v1/me/documents")
                .file(new MockMultipartFile("file", "certificate.pdf", "application/pdf", PDF))
                .param("category", "OTHER"), app)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        byte[] content = call(get("/api/v1/documents/{id}/content", JsonPath.<String>read(uploaded, "$.id")), app)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        assertThat(content).isEqualTo(PDF);
        call(get("/api/v1/teams"), app).andExpect(status().isForbidden());
    }

    @Test
    void aTokenWithoutAClientTypeIsTreatedAsTheApps() throws Exception {
        Account admin = data.account("SUPER_ADMIN", "EMPLOYEE");
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(properties.jwt().issuer())
                .subject(admin.userId().toString())
                .issuedAt(now)
                .expiresAt(now.plus(properties.jwt().accessTokenTtl()))
                .claim(JwtClaims.ROLES, List.of("SUPER_ADMIN", "EMPLOYEE"))
                .claim(JwtClaims.EMPLOYEE_ID, admin.employeeId().toString())
                .build();
        String token = "Bearer " + encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();

        call(get("/api/v1/me"), token).andExpect(status().isOk());
        call(get("/api/v1/employees"), token).andExpect(status().isForbidden());
    }

    @Test
    void onlyTheAppsOwnPathsAreOpenToIt() {
        assertThat(AppTokenScopeFilter.appPath("GET", "/me")).isTrue();
        assertThat(AppTokenScopeFilter.appPath("POST", "/me/attendance/events/sync")).isTrue();
        assertThat(AppTokenScopeFilter.appPath("POST", "/auth/password")).isTrue();
        assertThat(AppTokenScopeFilter.appPath("GET", "/documents/0b2c/content")).isTrue();
        assertThat(AppTokenScopeFilter.appPath("DELETE", "/documents/0b2c/content")).isFalse();
        assertThat(AppTokenScopeFilter.appPath("GET", "/documents/0b2c")).isFalse();
        assertThat(AppTokenScopeFilter.appPath("GET", "/meetings")).isFalse();
        assertThat(AppTokenScopeFilter.appPath("GET", "/employees/0b2c/documents")).isFalse();
    }

    private ResultActions call(AbstractMockHttpServletRequestBuilder<?> request, String bearer) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, bearer));
    }
}
