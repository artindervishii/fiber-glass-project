package com.fiberglassaa.identity;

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
import com.jayway.jsonpath.JsonPath;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class AdminFlowTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void createdEmployeeLogsInAndMustChangeThePasswordFirst() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER", "EMPLOYEE").email(), TestData.PASSWORD);
        String number = TestData.unique("NEW");

        String created = mvc.perform(post("/api/v1/employees").header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("employeeNumber", number, "firstName", "Arben",
                                "lastName", "Krasniqi", "email", number.toLowerCase() + "@example.test",
                                "jobTitle", "Fiber Optic Technician", "language", "sq"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.employee.roles[0]").value("EMPLOYEE"))
                .andExpect(jsonPath("$.employee.timeZone").value("Europe/Berlin"))
                .andExpect(jsonPath("$.employee.workSchedule.weeklyMinutes").value(2400))
                .andExpect(jsonPath("$.employee.account.mustChangePassword").value(true))
                .andReturn().getResponse().getContentAsString();
        String oneTimePassword = (String) json.readValue(created, Map.class).get("oneTimePassword");

        Tokens first = auth.login(number, oneTimePassword);
        assertThat(first.mustChangePassword()).isTrue();
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, first.bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_PASSWORD_CHANGE_REQUIRED"));

        mvc.perform(post("/api/v1/auth/password").header(HttpHeaders.AUTHORIZATION, first.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + oneTimePassword + "\",\"newPassword\":\"my-own-secret-9\"}"))
                .andExpect(status().isNoContent());
        Tokens refreshed = auth.refresh(first);

        assertThat(refreshed.mustChangePassword()).isFalse();
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, refreshed.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("sq"))
                .andExpect(jsonPath("$.jobTitle").value("Fiber Optic Technician"));
        assertThat(jdbc.queryForObject("select count(*) from audit_events where action = 'EMPLOYEE_CREATED' "
                + "and details->>'employeeNumber' = ?", Integer.class, number)).isEqualTo(1);
    }

    @Test
    void passwordResetEndsSessionsAndLiftsTheLock() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        Account employee = data.account("EMPLOYEE");
        Tokens session = auth.login(employee.email(), TestData.PASSWORD);
        for (int i = 0; i < 5; i++) {
            auth.loginRaw(employee.employeeNumber(), "wrong", "d", AuthTestClient.randomIp());
        }

        String reset = mvc.perform(post("/api/v1/employees/{id}/reset-password", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String oneTimePassword = (String) json.readValue(reset, Map.class).get("oneTimePassword");

        auth.refreshRaw(session.refreshToken(), session.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        Tokens afterReset = auth.login(employee.employeeNumber(), oneTimePassword);
        assertThat(afterReset.mustChangePassword()).isTrue();
    }

    @Test
    void deactivationDisablesLoginAndRefresh() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        Account employee = data.account("EMPLOYEE");
        Tokens session = auth.login(employee.email(), TestData.PASSWORD);

        mvc.perform(post("/api/v1/employees/{id}/deactivate", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.account.status").value("DISABLED"));

        auth.refreshRaw(session.refreshToken(), session.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.loginRaw(employee.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(jsonPath("$.code").value("AUTH_ACCOUNT_DISABLED"));

        mvc.perform(post("/api/v1/employees/{id}/activate", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(jsonPath("$.active").value(true));
        auth.login(employee.email(), TestData.PASSWORD);
    }

    @Test
    void onlySuperAdminsGrantAdministratorRoles() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        Tokens superAdmin = auth.dashboardLogin(data.account("SUPER_ADMIN").email(), TestData.PASSWORD);
        Account employee = data.account("EMPLOYEE");
        String body = "{\"roles\":[\"EMPLOYEE\",\"ADMIN\"]}";

        mvc.perform(put("/api/v1/employees/{id}/roles", employee.employeeId()).header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/employees/{id}/roles", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, superAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles.length()").value(2));
        mvc.perform(put("/api/v1/employees/{id}/roles", employee.employeeId()).header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\":[\"EMPLOYEE\",\"SUPERVISOR\",\"NOPE\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("roles"));
    }

    @Test
    void aRoleChangeFromAnOutdatedCopyConflicts() throws Exception {
        Tokens superAdmin = auth.dashboardLogin(data.account("SUPER_ADMIN").email(), TestData.PASSWORD);
        Account employee = data.account("EMPLOYEE");
        String read = mvc.perform(get("/api/v1/employees/{id}", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, superAdmin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long version = JsonPath.<Number>read(read, "$.version").longValue();
        String body = "{\"roles\":[\"EMPLOYEE\",\"SUPERVISOR\"],\"version\":" + version + "}";

        mvc.perform(put("/api/v1/employees/{id}/roles", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, superAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(version + 1));
        mvc.perform(put("/api/v1/employees/{id}/roles", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, superAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void roleChangesApplyToTheNextRequest() throws Exception {
        Tokens superAdmin = auth.dashboardLogin(data.account("SUPER_ADMIN").email(), TestData.PASSWORD);
        String code = TestData.unique("AUDITOR").toUpperCase().replace('-', '_');
        String role = mvc.perform(post("/api/v1/roles").header(HttpHeaders.AUTHORIZATION, superAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"Auditor\",\"permissions\":[\"audit.read\"]}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String roleId = (String) json.readValue(role, Map.class).get("id");
        try {
            Account auditor = data.account("EMPLOYEE", code);
            Tokens tokens = auth.dashboardLogin(auditor.email(), TestData.PASSWORD);
            mvc.perform(get("/api/v1/audit-events").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                    .andExpect(status().isOk());

            mvc.perform(put("/api/v1/roles/{id}", roleId).header(HttpHeaders.AUTHORIZATION, superAdmin.bearer())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"name\":\"Auditor\",\"permissions\":[],\"version\":0}"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/v1/audit-events").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                    .andExpect(status().isForbidden());
            mvc.perform(post("/api/v1/roles/{id}", roleId).header(HttpHeaders.AUTHORIZATION, superAdmin.bearer()))
                    .andExpect(status().isMethodNotAllowed());
        } finally {
            // Other tests share this database; leave no custom role behind.
            jdbc.update("delete from user_roles where role_id = ?::uuid", roleId);
            jdbc.update("delete from roles where id = ?::uuid", roleId);
        }
    }

    @Test
    void duplicateEmployeeNumberIsAConflictOnTheField() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        Account existing = data.account("EMPLOYEE");

        mvc.perform(post("/api/v1/employees").header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"employeeNumber\":\"" + existing.employeeNumber().toLowerCase()
                                + "\",\"firstName\":\"A\",\"lastName\":\"B\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("employeeNumber"));
    }

    @Test
    void employeesCannotManageAccounts() throws Exception {
        Tokens employee = auth.dashboardLogin(data.account("EMPLOYEE").email(), TestData.PASSWORD);
        Account other = data.account("EMPLOYEE");

        mvc.perform(post("/api/v1/employees").header(HttpHeaders.AUTHORIZATION, employee.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"employeeNumber\":\"X-1\",\"firstName\":\"A\",\"lastName\":\"B\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(post("/api/v1/employees/{id}/reset-password", other.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, employee.bearer()))
                .andExpect(status().isForbidden());
    }
}
