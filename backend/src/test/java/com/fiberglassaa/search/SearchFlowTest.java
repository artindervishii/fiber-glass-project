package com.fiberglassaa.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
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

/** Global search per type within the caller's scope, and the per-user recent searches. */
@IntegrationTest
class SearchFlowTest {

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
    /** Unique text in every searchable name of this test, so other tests' rows never match. */
    String tag;
    Account alpha;
    Account beta;
    Account supervisor;
    Account hr;
    Account me;
    UUID team;
    UUID project;
    UUID jobSite;

    @BeforeEach
    void world() {
        tag = "zq" + Long.toString(ThreadLocalRandom.current().nextLong(36L * 36 * 36 * 36 * 36 * 36), 36);
        alpha = account("EMPLOYEE");
        beta = account("EMPLOYEE");
        supervisor = account("SUPERVISOR", "EMPLOYEE");
        hr = account("HR_MANAGER", "EMPLOYEE");
        me = account("EMPLOYEE");
        jdbc.update("update employees set first_name = 'Arben', last_name = ?, job_title = 'Fiber Technician' "
                + "where id = ?", capitalised(tag) + "aj", alpha.employeeId());
        jdbc.update("update employees set first_name = 'Besa', last_name = ? where id = ?", capitalised(tag) + "ova",
                beta.employeeId());
        team = data.team(capitalised(tag) + " Crew", true);
        data.member(team, alpha.employeeId());
        data.supervisor(team, supervisor.employeeId());
        project = data.project("P-" + tag.toUpperCase(), "ACTIVE");
        jdbc.update("update projects set name = ? where id = ?", "FTTH " + capitalised(tag) + " North", project);
        jobSite = data.jobSite(project, capitalised(tag) + " Cabinet 7", true);
        jdbc.update("update job_sites set city = 'Leipzig' where id = ?", jobSite);
    }

    @Test
    void eachTypeIsSearchedWithItsOwnScope() throws Exception {
        String leaveId = requestLeave(alpha);
        String requestNumber = jdbc.queryForObject("select request_number from leave_requests where id = ?",
                String.class, UUID.fromString(leaveId));

        search(hr, Map.of("q", tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.query").value(tag))
                .andExpect(jsonPath("$.groups.length()").value(5))
                .andExpect(jsonPath("$.groups[0].type").value("EMPLOYEE"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(2))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(alpha.employeeId().toString()))
                .andExpect(jsonPath("$.groups[0].items[0].title").value("Arben " + capitalised(tag) + "aj"))
                .andExpect(jsonPath("$.groups[0].items[0].subtitle")
                        .value(alpha.employeeNumber() + " · Fiber Technician · " + capitalised(tag) + " Crew"))
                .andExpect(jsonPath("$.groups[0].items[0].status").doesNotExist())
                .andExpect(jsonPath("$.groups[1].type").value("TEAM"))
                .andExpect(jsonPath("$.groups[1].items[0].id").value(team.toString()))
                .andExpect(jsonPath("$.groups[2].type").value("PROJECT"))
                .andExpect(jsonPath("$.groups[2].items[0].subtitle").value("P-" + tag.toUpperCase()))
                .andExpect(jsonPath("$.groups[2].items[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.groups[3].type").value("JOB_SITE"))
                .andExpect(jsonPath("$.groups[3].items[0].subtitle")
                        .value("FTTH " + capitalised(tag) + " North · Leipzig"))
                .andExpect(jsonPath("$.groups[4].type").value("LEAVE_REQUEST"))
                .andExpect(jsonPath("$.groups[4].items[0].id").value(leaveId))
                .andExpect(jsonPath("$.groups[4].items[0].title").value(requestNumber))
                .andExpect(jsonPath("$.groups[4].items[0].subtitle").value("Arben " + capitalised(tag) + "aj"))
                .andExpect(jsonPath("$.groups[4].items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.groups[4].items[0].employee.id").value(alpha.employeeId().toString()))
                .andExpect(jsonPath("$.groups[4].items[0].date").exists());

        // A supervisor sees their team, its members and their requests, and projects; not other employees.
        search(supervisor, Map.of("q", tag))
                .andExpect(jsonPath("$.groups[0].type").value("EMPLOYEE"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(1))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(alpha.employeeId().toString()))
                .andExpect(jsonPath("$.groups[1].type").value("TEAM"))
                .andExpect(jsonPath("$.groups[4].type").value("LEAVE_REQUEST"));
        // A plain employee finds none of it.
        search(me, Map.of("q", tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groups.length()").value(0));

        // The request number finds the request first; only the asked types are searched.
        search(hr, Map.of("q", requestNumber, "types", "LEAVE_REQUEST,PROJECT"))
                .andExpect(jsonPath("$.groups.length()").value(1))
                .andExpect(jsonPath("$.groups[0].type").value("LEAVE_REQUEST"))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(leaveId));
    }

    @Test
    void exactNumbersComeFirstAndInactiveRecordsLast() throws Exception {
        search(hr, Map.of("q", beta.employeeNumber().toLowerCase(), "types", "EMPLOYEE"))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(beta.employeeId().toString()));

        // An inactive exact match is left out by default, and ranked after every active match on request.
        jdbc.update("update employees set active = false, deactivated_at = now() where id = ?", beta.employeeId());
        search(hr, Map.of("q", beta.employeeNumber().toLowerCase(), "types", "EMPLOYEE"))
                .andExpect(jsonPath("$.groups.length()").value(0));
        search(hr, Map.of("q", tag, "types", "EMPLOYEE"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(1))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(alpha.employeeId().toString()));
        search(hr, Map.of("q", tag, "types", "EMPLOYEE", "includeArchived", "true"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(2))
                .andExpect(jsonPath("$.groups[0].items[0].id").value(alpha.employeeId().toString()))
                .andExpect(jsonPath("$.groups[0].items[1].id").value(beta.employeeId().toString()))
                .andExpect(jsonPath("$.groups[0].items[1].status").value("INACTIVE"));
        search(hr, Map.of("q", tag, "types", "EMPLOYEE", "limit", "1", "includeArchived", "true"))
                .andExpect(jsonPath("$.groups[0].totalItems").value(2))
                .andExpect(jsonPath("$.groups[0].items.length()").value(1));
    }

    @Test
    void archivedProjectsTheirSitesAndInactiveTeamsOnlyOnRequest() throws Exception {
        UUID oldTeam = data.team(capitalised(tag) + " Old Crew", false);
        UUID oldProject = data.project("P-" + tag.toUpperCase() + "-OLD", "ARCHIVED");
        UUID oldSite = data.jobSite(oldProject, capitalised(tag) + " Cabinet 1", true);
        UUID closedSite = data.jobSite(project, capitalised(tag) + " Cabinet 2", false);
        String types = "TEAM,PROJECT,JOB_SITE";

        search(hr, Map.of("q", tag, "types", types))
                .andExpect(jsonPath("$.groups[?(@.type=='TEAM')].totalItems").value(1))
                .andExpect(jsonPath("$.groups[?(@.type=='PROJECT')].totalItems").value(1))
                .andExpect(jsonPath("$.groups[?(@.type=='JOB_SITE')].totalItems").value(1))
                .andExpect(jsonPath("$.groups[?(@.type=='JOB_SITE')].items[0].id").value(jobSite.toString()));

        search(hr, Map.of("q", tag, "types", types, "includeArchived", "true"))
                .andExpect(jsonPath("$.groups[?(@.type=='TEAM')].items[*].id")
                        .value(org.hamcrest.Matchers.contains(team.toString(), oldTeam.toString())))
                .andExpect(jsonPath("$.groups[?(@.type=='PROJECT')].items[*].id")
                        .value(org.hamcrest.Matchers.contains(project.toString(), oldProject.toString())))
                .andExpect(jsonPath("$.groups[?(@.type=='PROJECT')].items[1].status").value("ARCHIVED"))
                .andExpect(jsonPath("$.groups[?(@.type=='JOB_SITE')].totalItems").value(3))
                .andExpect(jsonPath("$.groups[?(@.type=='JOB_SITE')].items[0].id").value(jobSite.toString()));

        // Recent searches still show what was picked, archived or not.
        addRecent(hr, Map.of("resultType", "PROJECT", "resultId", oldProject)).andExpect(status().isOk());
        addRecent(hr, Map.of("resultType", "JOB_SITE", "resultId", oldSite)).andExpect(status().isOk());
        addRecent(hr, Map.of("resultType", "JOB_SITE", "resultId", closedSite)).andExpect(status().isOk());
        perform(get("/api/v1/search/recent"), hr).andExpect(jsonPath("$.items.length()").value(3));
    }

    @Test
    void searchTextAndLimitAreValidated() throws Exception {
        search(hr, Map.of("q", "a")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("q"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_SHORT"));
        search(hr, Map.of("q", "%%_")).andExpect(status().isBadRequest());
        search(hr, Map.of("q", "x".repeat(101))).andExpect(status().isBadRequest());
        search(hr, Map.of("q", tag, "limit", "0")).andExpect(status().isBadRequest());
        search(hr, Map.of("q", tag, "limit", "21")).andExpect(status().isBadRequest());
        perform(get("/api/v1/search"), hr).andExpect(status().isBadRequest());
        // Wildcards are taken literally: "zq%" is "zq", never "anything".
        search(hr, Map.of("q", "%" + tag + "%", "types", "TEAM")).andExpect(jsonPath("$.groups[0].totalItems").value(1));
        mvc.perform(get("/api/v1/search").param("q", tag)).andExpect(status().isUnauthorized());
    }

    @Test
    void recentSearchesArePersonalAndShowCurrentVisibleResults() throws Exception {
        String query = addRecent(supervisor, Map.of("query", "  Krasn "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("QUERY"))
                .andExpect(jsonPath("$.query").value("Krasn"))
                .andExpect(jsonPath("$.result").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        String queryId = json.readTree(query).get("id").asString();
        addRecent(supervisor, Map.of("query", "krasn"))
                .andExpect(jsonPath("$.id").value(queryId))
                .andExpect(jsonPath("$.query").value("krasn"));
        addRecent(supervisor, Map.of("resultType", "EMPLOYEE", "resultId", alpha.employeeId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("RESULT"))
                .andExpect(jsonPath("$.result.type").value("EMPLOYEE"))
                .andExpect(jsonPath("$.result.title").value("Arben " + capitalised(tag) + "aj"));
        addRecent(supervisor, Map.of("resultType", "EMPLOYEE", "resultId", beta.employeeId()))
                .andExpect(status().isNotFound());
        addRecent(supervisor, Map.of("resultType", "TEAM", "resultId", team)).andExpect(status().isOk());

        perform(get("/api/v1/search/recent"), supervisor)
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[0].result.type").value("TEAM"))
                .andExpect(jsonPath("$.items[1].result.id").value(alpha.employeeId().toString()))
                .andExpect(jsonPath("$.items[2].id").value(queryId));
        // Someone else's list is their own; their entries can't be deleted by others.
        perform(get("/api/v1/search/recent"), me).andExpect(jsonPath("$.items.length()").value(0));
        perform(delete("/api/v1/search/recent/{id}", queryId), me).andExpect(status().isNotFound());

        // Once the member leaves the supervisor's team, that result is left out.
        jdbc.update("delete from team_members where team_id = ? and employee_id = ?", team, alpha.employeeId());
        perform(get("/api/v1/search/recent"), supervisor)
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].result.type").value("TEAM"))
                .andExpect(jsonPath("$.items[1].kind").value("QUERY"));

        perform(delete("/api/v1/search/recent/{id}", queryId), supervisor).andExpect(status().isNoContent());
        perform(delete("/api/v1/search/recent/{id}", queryId), supervisor).andExpect(status().isNotFound());
        perform(delete("/api/v1/search/recent"), supervisor).andExpect(status().isNoContent());
        perform(get("/api/v1/search/recent"), supervisor).andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void recentSearchesKeepTheNewestAndValidateTheirShape() throws Exception {
        for (int i = 0; i < 25; i++) {
            addRecent(hr, Map.of("query", "search " + i)).andExpect(status().isOk());
        }
        perform(get("/api/v1/search/recent"), hr)
                .andExpect(jsonPath("$.items.length()").value(10))
                .andExpect(jsonPath("$.items[0].query").value("search 24"));
        assertThat(jdbc.queryForObject("select count(*) from recent_searches where user_id = ?", Integer.class,
                hr.userId())).isEqualTo(20);

        addRecent(hr, Map.of("query", "both", "resultType", "TEAM", "resultId", team))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("resultType"));
        addRecent(hr, Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("query"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));
        addRecent(hr, Map.of("resultType", "TEAM")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("resultId"));
        addRecent(hr, Map.of("resultType", "TEAM", "resultId", UUID.randomUUID())).andExpect(status().isNotFound());
        addRecent(hr, Map.of("query", "x".repeat(101))).andExpect(status().isBadRequest());

        mvc.perform(get("/api/v1/search/recent")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/search/recent").contentType(MediaType.APPLICATION_JSON).content("{\"query\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/v1/search/recent")).andExpect(status().isUnauthorized());
    }

    private String requestLeave(Account account) throws Exception {
        String region = "ZZ-" + Long.toHexString(System.nanoTime() & 0xfffff).toUpperCase();
        jdbc.update("update employees set holiday_region = ? where id = ?", region, account.employeeId());
        LocalDate monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .plusWeeks(1);
        String body = mvc.perform(post("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(account))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", monday,
                                "endDate", monday))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asString();
    }

    private ResultActions search(Account account, Map<String, String> params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/v1/search");
        params.forEach(request::param);
        return perform(request, account);
    }

    private ResultActions addRecent(Account account, Map<String, Object> body) throws Exception {
        return perform(post("/api/v1/search/recent").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)), account);
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token(account)));
    }

    private Account account(String... accountRoles) {
        Account account = data.account(accountRoles);
        roles.put(account, accountRoles);
        return account;
    }

    private String token(Account account) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles.get(account)));
    }

    private static String capitalised(String text) {
        return Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }
}
