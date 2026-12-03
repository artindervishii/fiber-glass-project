package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.jayway.jsonpath.JsonPath;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** A team's minimum crew warns before leave takes it below; approving anyway needs a reason. */
@IntegrationTest
class LeaveStaffingFlowTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper json;

    final Map<Account, String[]> roles = new HashMap<>();
    Account anna;
    Account ben;
    Account cleo;
    Account supervisor;
    UUID team;
    LocalDate monday;

    @BeforeEach
    void crew() {
        anna = account("EMPLOYEE");
        ben = account("EMPLOYEE");
        cleo = account("EMPLOYEE");
        supervisor = account("SUPERVISOR", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        String region = "ZZ-" + Long.toHexString(System.nanoTime() & 0xfffff).toUpperCase();
        for (Account member : List.of(anna, ben, cleo)) {
            data.member(team, member.employeeId());
            jdbc.update("update employees set holiday_region = ? where id = ?", region, member.employeeId());
        }
        data.supervisor(team, supervisor.employeeId());
        monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusWeeks(1);
        if (monday.plusDays(4).getYear() != monday.getYear()) {
            monday = monday.plusWeeks(2);
        }
    }

    @AfterEach
    void warningOn() {
        jdbc.update("update company_settings set staffing_warning = true");
    }

    @Test
    void approvingBelowTheMinimumCrewNeedsAReason() throws Exception {
        setMinCrew(2);
        String benLeave = requestLeave(ben, monday);
        decide(benLeave, "approve", Map.of()).andExpect(status().isOk());
        String annaLeave = requestLeave(anna, monday);

        perform(get("/api/v1/leave-requests/{id}/staffing", annaLeave), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.team.id").value(team.toString()))
                .andExpect(jsonPath("$.minCrew").value(2))
                .andExpect(jsonPath("$.members").value(3))
                .andExpect(jsonPath("$.warningEnabled").value(true))
                .andExpect(jsonPath("$.conflict").value(true))
                .andExpect(jsonPath("$.days.length()").value(1))
                .andExpect(jsonPath("$.days[0].date").value(monday.toString()))
                .andExpect(jsonPath("$.days[0].onSite").value(1))
                .andExpect(jsonPath("$.days[0].onSiteWithoutRequest").value(2))
                .andExpect(jsonPath("$.days[0].belowMinimum").value(true));

        String calendar = perform(get("/api/v1/leave-calendar/staffing").param("from", monday.toString())
                .param("to", monday.plusDays(4).toString()), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams.length()").value(1))
                .andExpect(jsonPath("$.teams[0].minCrew").value(2))
                .andExpect(jsonPath("$.teams[0].members").value(3))
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<Map<String, Object>>read(calendar, "$.teams[0].days[0]")).containsAllEntriesOf(Map.of(
                "date", monday.toString(), "approvedAbsent", 1, "pendingAbsent", 1, "onSite", 2,
                "onSiteIfPendingApproved", 1, "belowMinimum", false, "belowMinimumIfPendingApproved", true));

        decide(annaLeave, "approve", Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("overrideReason"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
        decide(annaLeave, "approve", Map.of("overrideReason", "Cover by the neighbouring crew"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        assertThat(jdbc.queryForObject("""
                select details->>'staffingOverrideReason' from audit_events
                where action = 'LEAVE_REQUEST_APPROVED' and entity_id = ?""", String.class, UUID.fromString(annaLeave)))
                .isEqualTo("Cover by the neighbouring crew");

        // With the company's warning off, nobody is asked.
        jdbc.update("update company_settings set staffing_warning = false");
        decide(requestLeave(cleo, monday), "approve", Map.of()).andExpect(status().isOk());
    }

    @Test
    void staffingFollowsTheLeaveScope() throws Exception {
        setMinCrew(2);
        String leave = requestLeave(anna, monday);
        Account stranger = account("SUPERVISOR", "EMPLOYEE");
        data.supervisor(data.team(TestData.unique("Crew"), true), stranger.employeeId());

        perform(get("/api/v1/leave-calendar/staffing").param("from", monday.toString())
                .param("to", monday.toString()), stranger)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams[?(@.team.id=='" + team + "')]").isEmpty());
        perform(get("/api/v1/leave-calendar/staffing").param("from", monday.toString())
                .param("to", monday.toString()).param("teamId", team.toString()), stranger)
                .andExpect(jsonPath("$.teams.length()").value(0));
        perform(get("/api/v1/leave-requests/{id}/staffing", leave), stranger).andExpect(status().isForbidden());
        perform(get("/api/v1/leave-calendar/staffing").param("from", monday.toString())
                .param("to", monday.toString()), cleo).andExpect(status().isForbidden());
        perform(get("/api/v1/leave-calendar/staffing").param("from", monday.toString())
                .param("to", monday.plusDays(70).toString()), supervisor).andExpect(status().isBadRequest());
        // A team without a minimum has no conflicts.
        setMinCrew(0);
        perform(get("/api/v1/leave-requests/{id}/staffing", leave), supervisor)
                .andExpect(jsonPath("$.minCrew").doesNotExist())
                .andExpect(jsonPath("$.conflict").value(false));
    }

    /** Through the team endpoint, as the dashboard does: 0 removes the minimum. */
    private void setMinCrew(int minCrew) throws Exception {
        Account hr = account("HR_MANAGER", "EMPLOYEE");
        String current = perform(get("/api/v1/teams/{id}", team), hr).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> body = Map.of("name", JsonPath.read(current, "$.name"), "active", true,
                "minCrew", minCrew, "version", JsonPath.read(current, "$.version"));
        perform(put("/api/v1/teams/{id}", team).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)), hr)
                .andExpect(status().isOk())
                .andExpect(minCrew == 0 ? jsonPath("$.minCrew").doesNotExist() : jsonPath("$.minCrew").value(minCrew));
    }

    private String requestLeave(Account account, LocalDate day) throws Exception {
        String body = perform(post("/api/v1/me/leave-requests").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", day, "endDate", day))), account)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    private ResultActions decide(String leaveId, String action, Map<String, Object> body) throws Exception {
        return perform(post("/api/v1/leave-requests/{id}/" + action, leaveId).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)), supervisor);
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, TestTokens.bearer(
                tokens.accessToken(account.userId(), account.employeeId(), roles.get(account)))));
    }

    private Account account(String... accountRoles) {
        Account account = data.account(accountRoles);
        roles.put(account, accountRoles);
        return account;
    }
}
