package com.fiberglassaa.identity;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.AuthTestClient.Tokens;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Object-level authorization: self, own teams, everyone. */
@IntegrationTest
class EmployeeAccessTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    Account supervisor;
    Account member;
    Account outsider;
    UUID team;

    @BeforeEach
    void crew() {
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        member = data.account("EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, member.employeeId());
        data.supervisor(team, supervisor.employeeId());
    }

    @Test
    void employeeReadsOnlyTheirOwnRecord() throws Exception {
        Tokens tokens = auth.dashboardLogin(member.email(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/employees/{id}", member.employeeId()).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/employees/{id}", outsider.employeeId()).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/v1/employees").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(member.employeeId().toString()));
    }

    @Test
    void supervisorIsLimitedToTheirOwnTeam() throws Exception {
        Tokens tokens = auth.dashboardLogin(supervisor.email(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/employees/{id}", member.employeeId()).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.team.id").value(team.toString()));
        mvc.perform(get("/api/v1/employees/{id}", outsider.employeeId()).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/employees").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.items[*].id", containsInAnyOrder(member.employeeId().toString(),
                        supervisor.employeeId().toString())));
        mvc.perform(get("/api/v1/teams/{id}", team).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[0].id").value(member.employeeId().toString()));
        mvc.perform(get("/api/v1/teams").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].memberCount").value(1));
        mvc.perform(put("/api/v1/teams/{id}/members/{employee}", team, outsider.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isForbidden());
    }

    @Test
    void hrSeesEveryoneAndFiltersByTeam() throws Exception {
        Tokens tokens = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/employees/{id}", outsider.employeeId()).header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/employees").param("teamId", team.toString())
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].team.id").value(team.toString()));
        mvc.perform(get("/api/v1/employees").param("search", member.employeeNumber().substring(2))
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.items[0].id").value(member.employeeId().toString()));
        mvc.perform(get("/api/v1/employees").param("sort", "passwordHash,asc")
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("sort"));
    }

    @Test
    void theRoleFilterKeepsEmployeesWhoseAccountHoldsTheRole() throws Exception {
        Tokens tokens = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/employees").param("role", "SUPERVISOR").param("search", supervisor.employeeNumber())
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(supervisor.employeeId().toString()));
        mvc.perform(get("/api/v1/employees").param("role", "SUPERVISOR").param("search", member.employeeNumber())
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/employees").param("role", "EMPLOYEE").param("teamId", team.toString())
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.totalItems").value(1));
        mvc.perform(get("/api/v1/employees").param("role", "NO_SUCH_ROLE")
                        .header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    @Test
    void teamChangesNeedTeamsManage() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);

        mvc.perform(put("/api/v1/teams/{id}/members/{employee}", team, outsider.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, admin.bearer()).contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members.length()").value(2));
        // Moving to another team removes the old membership.
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        mvc.perform(put("/api/v1/teams/{id}/members/{employee}", otherTeam, outsider.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, admin.bearer()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/teams/{id}", team).header(HttpHeaders.AUTHORIZATION, admin.bearer()))
                .andExpect(jsonPath("$.members.length()").value(1));
    }
}
