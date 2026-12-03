package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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

/** /projects/{id}/teams: members follow the team in and out of the project; scope, validation and audit. */
@IntegrationTest
class ProjectTeamFlowTest {

    private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Europe/Berlin"));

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

    Account admin;
    Account supervisor;
    Account employee;
    Account first;
    Account second;
    Account joiner;
    UUID team;
    UUID project;
    UUID site;

    @BeforeEach
    void setUp() {
        admin = data.account("ADMIN");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        employee = data.account("EMPLOYEE");
        first = data.account("EMPLOYEE");
        second = data.account("EMPLOYEE");
        joiner = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, first.employeeId());
        data.member(team, second.employeeId());
        data.supervisor(team, supervisor.employeeId());
        project = data.project(TestData.unique("P"), "ACTIVE");
        site = data.jobSite(project, TestData.unique("Lot"), true);
    }

    @Test
    void membersFollowTheTeamIntoAndOutOfTheProject() throws Exception {
        String created = assign(admin, Map.of("teamId", team, "validFrom", TODAY.minusDays(7).toString()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.project.id").value(project.toString()))
                .andExpect(jsonPath("$.team.id").value(team.toString()))
                .andExpect(jsonPath("$.jobSite").doesNotExist())
                .andExpect(jsonPath("$.validTo").doesNotExist())
                .andExpect(jsonPath("$.memberCount").value(2))
                .andReturn().getResponse().getContentAsString();
        UUID assignment = UUID.fromString(JsonPath.read(created, "$.id"));
        assertThat(validity(first, assignment)).containsExactly(TODAY.minusDays(7) + "..open");
        jobSites(second).andExpect(jsonPath("$[*].id").value(hasItem(site.toString())));

        // A new member is assigned from today; a leaver's assignment ends today.
        perform(put("/api/v1/teams/{team}/members/{employee}", team, joiner.employeeId()), admin)
                .andExpect(status().isOk());
        perform(delete("/api/v1/teams/{team}/members/{employee}", team, first.employeeId()), admin)
                .andExpect(status().isOk());
        assertThat(validity(joiner, assignment)).containsExactly(TODAY + "..open");
        assertThat(validity(first, assignment)).containsExactly(TODAY.minusDays(7) + ".." + TODAY);
        assertThat(count("select count(*) from audit_events where action = 'ASSIGNMENT_CREATED' "
                + "and subject_employee_id = ?", joiner.employeeId())).isEqualTo(1);

        perform(get("/api/v1/projects/{project}/teams", project), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(assignment.toString()))
                .andExpect(jsonPath("$[0].memberCount").value(2));

        perform(delete("/api/v1/projects/{project}/teams/{id}", project, assignment), admin)
                .andExpect(status().isNoContent());
        assertThat(count("select count(*) from employee_assignments where team_assignment_id = ?", assignment))
                .isZero();
        jobSites(second).andExpect(jsonPath("$[*].id").value(not(hasItem(site.toString()))));
        assertThat(count("select count(*) from audit_events where entity_id = ? and action in "
                + "('PROJECT_TEAM_ASSIGNED', 'PROJECT_TEAM_REMOVED')", assignment)).isEqualTo(2);
    }

    @Test
    void aFutureAssignmentStartsJoinersOnItsFirstDayAndForgetsLeaversWhoNeverStarted() throws Exception {
        LocalDate start = TODAY.plusDays(10);
        String created = assign(admin, Map.of("teamId", team, "jobSiteId", site, "validFrom", start.toString(),
                "validTo", start.plusDays(20).toString()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jobSite.id").value(site.toString()))
                .andReturn().getResponse().getContentAsString();
        UUID assignment = UUID.fromString(JsonPath.read(created, "$.id"));

        perform(put("/api/v1/teams/{team}/members/{employee}", team, joiner.employeeId()), admin)
                .andExpect(status().isOk());
        perform(delete("/api/v1/teams/{team}/members/{employee}", team, first.employeeId()), admin)
                .andExpect(status().isOk());

        assertThat(validity(joiner, assignment)).containsExactly(start + ".." + start.plusDays(20));
        assertThat(validity(first, assignment)).isEmpty();
    }

    @Test
    void assignmentsAreCheckedAndOnlyManagersChangeThem() throws Exception {
        assign(admin, Map.of("teamId", team, "validFrom", TODAY.toString())).andExpect(status().isCreated());
        assign(admin, Map.of("teamId", team, "validFrom", TODAY.plusDays(30).toString()))
                .andExpect(status().isConflict());

        UUID otherSite = data.jobSite(data.project(TestData.unique("P"), "ACTIVE"), TestData.unique("Lot"), true);
        assign(admin, Map.of("teamId", data.team(TestData.unique("Crew"), true), "jobSiteId", otherSite,
                "validFrom", TODAY.toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("jobSiteId"));
        assign(admin, Map.of("teamId", data.team(TestData.unique("Crew"), true), "validFrom", TODAY.toString(),
                "validTo", TODAY.minusDays(1).toString()))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("validTo"));
        assign(admin, Map.of("teamId", data.team(TestData.unique("Crew"), false), "validFrom", TODAY.toString()))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("teamId"));
        perform(post("/api/v1/projects/{project}/teams", UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("teamId", team, "validFrom", TODAY.toString()))), admin)
                .andExpect(status().isNotFound());

        assign(supervisor, Map.of("teamId", team, "validFrom", TODAY.plusYears(2).toString()))
                .andExpect(status().isForbidden());
        perform(get("/api/v1/projects/{project}/teams", project), employee).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/projects/{project}/teams", project)).andExpect(status().isUnauthorized());
        UUID existing = UUID.fromString(JsonPath.read(perform(get("/api/v1/projects/{project}/teams", project), admin)
                .andReturn().getResponse().getContentAsString(), "$[0].id"));
        perform(delete("/api/v1/projects/{project}/teams/{id}", project, existing), supervisor)
                .andExpect(status().isForbidden());
        perform(delete("/api/v1/projects/{project}/teams/{id}", UUID.randomUUID(), existing), admin)
                .andExpect(status().isNotFound());
    }

    private ResultActions assign(Account account, Map<String, Object> body) throws Exception {
        return perform(post("/api/v1/projects/{project}/teams", project).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new HashMap<>(body))), account);
    }

    private ResultActions jobSites(Account account) throws Exception {
        return perform(get("/api/v1/me/job-sites"), account).andExpect(status().isOk());
    }

    /** The employee's assignments from the team assignment, as "from..to" ("open" when open-ended). */
    private List<String> validity(Account account, UUID teamAssignment) {
        return jdbc.queryForList("""
                select valid_from || '..' || coalesce(valid_to::text, 'open') from employee_assignments
                where team_assignment_id = ? and employee_id = ? order by valid_from""",
                String.class, teamAssignment, account.employeeId());
    }

    private int count(String sql, Object... args) {
        Integer count = jdbc.queryForObject(sql, Integer.class, args);
        return count == null ? 0 : count;
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        String[] roles = account == admin ? new String[] {"ADMIN"}
                : account == supervisor ? new String[] {"SUPERVISOR", "EMPLOYEE"} : new String[] {"EMPLOYEE"};
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION,
                TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles))));
    }
}
