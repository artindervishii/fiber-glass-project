package com.fiberglassaa.identity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class AccessEndpointTest {

    private static final String URL = "/api/v1/me/access";

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void anEmployeeSeesOwnScopesAndNoDashboard() throws Exception {
        Account employee = data.account("EMPLOYEE");

        mvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, auth.login(employee.email(), TestData.PASSWORD).bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(employee.userId().toString()))
                .andExpect(jsonPath("$.employeeId").value(employee.employeeId().toString()))
                .andExpect(jsonPath("$.roles").value(Matchers.contains("EMPLOYEE")))
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.read')].scope").value(Matchers.contains("SELF")))
                .andExpect(jsonPath("$.permissions[?(@.code == 'attendance.record')]", Matchers.hasSize(1)))
                .andExpect(jsonPath("$.permissions[?(@.code == 'attendance.record')].scope").isEmpty())
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.approve')]").isEmpty())
                .andExpect(jsonPath("$.permissions[?(@.code == 'sitereports.write')]").isEmpty())
                .andExpect(jsonPath("$.canUseDashboard").value(false))
                .andExpect(jsonPath("$.policies").doesNotExist());
    }

    @Test
    void rolesAddUpToTheWidestScopePerPermission() throws Exception {
        Account supervisor = data.account("EMPLOYEE", "SUPERVISOR");
        Account hr = data.account("EMPLOYEE", "SUPERVISOR", "HR_MANAGER");

        mvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, bearer(supervisor, "EMPLOYEE", "SUPERVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.approve')].scope").value(Matchers.contains("TEAM")))
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.read')].scope").value(Matchers.contains("TEAM")))
                // Supervisors write daily site reports in the app, which shows its entries from this list.
                .andExpect(jsonPath("$.permissions[?(@.code == 'sitereports.write')]", Matchers.hasSize(1)))
                .andExpect(jsonPath("$.permissions[?(@.code == 'sitereports.write')].scope").isEmpty())
                .andExpect(jsonPath("$.permissions[?(@.code == 'sitereports.read')]", Matchers.hasSize(1)))
                .andExpect(jsonPath("$.canUseDashboard").value(true))
                // Read-only for labels, without settings.manage.
                .andExpect(jsonPath("$.permissions[?(@.code == 'settings.manage')]").isEmpty())
                .andExpect(jsonPath("$.policies.overtimeRule").value(overtimeRule()));
        mvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, bearer(hr, "EMPLOYEE", "SUPERVISOR", "HR_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles").value(Matchers.contains("EMPLOYEE", "HR_MANAGER", "SUPERVISOR")))
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.approve')].scope").value(Matchers.contains("ALL")))
                .andExpect(jsonPath("$.permissions[?(@.code == 'employees.manage')]", Matchers.hasSize(1)))
                .andExpect(jsonPath("$.permissions[?(@.code == 'leave.read')]", Matchers.hasSize(1)));
    }

    @Test
    void worksForAnAccountWithoutAnEmployeeRecord() throws Exception {
        UUID admin = data.userWithoutEmployee(TestData.unique("admin") + "@example.test", "ADMIN");

        mvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestTokens.bearer(tokens.accessToken(admin, null, "ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(admin.toString()))
                .andExpect(jsonPath("$.employeeId").doesNotExist())
                .andExpect(jsonPath("$.permissions[?(@.code == 'documents.medical.read')]").isEmpty())
                .andExpect(jsonPath("$.canUseDashboard").value(true))
                .andExpect(jsonPath("$.policies.overtimeRule").value(overtimeRule()));
    }

    @Test
    void needsAToken() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }

    private String overtimeRule() {
        return jdbc.queryForObject("select overtime_rule from company_settings", String.class);
    }

    private String bearer(Account account, String... roles) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }
}
