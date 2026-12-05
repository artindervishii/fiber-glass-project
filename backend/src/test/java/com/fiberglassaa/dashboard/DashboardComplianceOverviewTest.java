package com.fiberglassaa.dashboard;

import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The overview's compliance and site report parts on Thursday 26 Nov 2026 in Berlin. Compliance counts the caller's
 * scope (a supervisor's team is exact); site reports count every job site, so those checks compare before and after.
 */
class DashboardComplianceOverviewTest extends AttendanceIntegrationTestBase {

    private static final String OVERVIEW = "/api/v1/dashboard/overview";
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 26);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    Account supervisor;
    Account first;
    Account second;
    Account hr;
    Account admin;
    UUID team;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T09:00");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        first = data.account("EMPLOYEE");
        second = data.account("EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        admin = data.account("ADMIN", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, first.employeeId());
        data.member(team, second.employeeId());
        data.supervisor(team, supervisor.employeeId());
    }

    @Test
    void eachPartFollowsItsPermission() throws Exception {
        mvc.perform(get(OVERVIEW).header(HttpHeaders.AUTHORIZATION, api.employee(first)))
                .andExpect(status().isForbidden());
        mvc.perform(get(OVERVIEW).header(HttpHeaders.AUTHORIZATION, api.bearer(hr, "HR_MANAGER", "EMPLOYEE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.compliance.qualificationsExpiringSoon").isNumber())
                .andExpect(jsonPath("$.compliance.briefingsOpen").isNumber())
                .andExpect(jsonPath("$.siteReports").doesNotExist());
        mvc.perform(get(OVERVIEW).header(HttpHeaders.AUTHORIZATION, api.bearer(admin, "ADMIN", "EMPLOYEE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.compliance.qualificationsExpired").isNumber())
                .andExpect(jsonPath("$.siteReports.missingYesterday").isNumber())
                .andExpect(jsonPath("$.siteReports.submittedToday").isNumber());
    }

    @Test
    void complianceCountsTheSupervisorsTeam() throws Exception {
        UUID type = qualificationType();
        qualification(first, type, TODAY.plusDays(5));
        qualification(second, type, TODAY.minusDays(2));
        Account outsider = data.account("EMPLOYEE");
        qualification(outsider, type, TODAY.minusDays(2));
        UUID briefing = briefing(List.of(first, second, outsider), TODAY.plusDays(1));

        clock.setBerlin("2026-11-28T09:00");
        overview(supervisor, null)
                .andExpect(jsonPath("$.compliance.qualificationsExpiringSoon").value(1))
                .andExpect(jsonPath("$.compliance.qualificationsExpired").value(1))
                .andExpect(jsonPath("$.compliance.briefingsOverdueRecipients").value(2))
                .andExpect(jsonPath("$.compliance.briefingsOpen").value(1));

        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", briefing)
                        .header(HttpHeaders.AUTHORIZATION, api.employee(first))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"answers\":[]}"))
                .andExpect(status().isOk());
        overview(supervisor, null)
                .andExpect(jsonPath("$.compliance.briefingsOverdueRecipients").value(1))
                .andExpect(jsonPath("$.compliance.briefingsOpen").value(1));
        // HR narrowed to the team counts the same people.
        overview(hr, team)
                .andExpect(jsonPath("$.compliance.qualificationsExpired").value(1))
                .andExpect(jsonPath("$.compliance.briefingsOverdueRecipients").value(1));
        // A team outside the supervisor's scope counts nobody.
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(otherTeam, outsider.employeeId());
        overview(supervisor, otherTeam)
                .andExpect(jsonPath("$.compliance.qualificationsExpired").value(0))
                .andExpect(jsonPath("$.compliance.briefingsOverdueRecipients").value(0))
                .andExpect(jsonPath("$.compliance.briefingsOpen").value(0));
    }

    @Test
    void siteReportsCountYesterdaysGapsAndTodaysSubmissions() throws Exception {
        UUID project = data.project(TestData.unique("FTTH"), "ACTIVE");
        UUID site = data.jobSite(project, TestData.unique("Lot"), true);
        data.assignment(first.employeeId(), project, site, LocalDate.of(2026, 1, 1), null);
        data.assignment(supervisor.employeeId(), project, null, LocalDate.of(2026, 1, 1), null);
        JsonNode before = siteReports();

        api.sync(first, located(AttendanceEventType.WORK_START, "2026-11-25T07:00", site),
                located(AttendanceEventType.WORK_STOP, "2026-11-25T15:00"));
        JsonNode withCrew = siteReports();
        assertThat(withCrew.get("missingYesterday").asInt()).isEqualTo(before.get("missingYesterday").asInt() + 1);

        String created = mvc.perform(post("/api/v1/me/site-reports").header(HttpHeaders.AUTHORIZATION, writer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("jobSiteId", site, "date", "2026-11-25"))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode report = json.readTree(created);
        String id = report.get("id").asString();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("workPerformed", "Ducts laid.");
        body.put("quantities", List.of());
        body.put("weather", Map.of("condition", "CLOUDY"));
        body.put("version", report.get("version").asLong());
        String saved = mvc.perform(put("/api/v1/me/site-reports/{id}", id).header(HttpHeaders.AUTHORIZATION, writer())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        // A draft doesn't fill the gap; the submitted report does.
        assertThat(siteReports().get("missingYesterday").asInt()).isEqualTo(withCrew.get("missingYesterday").asInt());
        mvc.perform(post("/api/v1/me/site-reports/{id}/submit", id).header(HttpHeaders.AUTHORIZATION, writer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":" + json.readTree(saved).get("version").asLong() + "}"))
                .andExpect(status().isOk());

        JsonNode after = siteReports();
        assertThat(after.get("missingYesterday").asInt()).isEqualTo(before.get("missingYesterday").asInt());
        assertThat(after.get("submittedToday").asInt()).isEqualTo(before.get("submittedToday").asInt() + 1);
    }

    private org.springframework.test.web.servlet.ResultActions overview(Account account, UUID teamId)
            throws Exception {
        var request = get(OVERVIEW).header(HttpHeaders.AUTHORIZATION, account.equals(hr)
                ? api.bearer(hr, "HR_MANAGER", "EMPLOYEE") : api.bearer(account, "SUPERVISOR", "EMPLOYEE"));
        if (teamId != null) {
            request.param("teamId", teamId.toString());
        }
        return mvc.perform(request).andExpect(status().isOk());
    }

    private JsonNode siteReports() throws Exception {
        String body = mvc.perform(get(OVERVIEW).header(HttpHeaders.AUTHORIZATION,
                        api.bearer(admin, "ADMIN", "EMPLOYEE")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("siteReports");
    }

    private String writer() {
        return api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    private UUID qualificationType() throws Exception {
        String response = mvc.perform(post("/api/v1/qualification-types")
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(hr, "HR_MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("name", TestData.unique("First aid"),
                                "reminderDays", 30))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(response).get("id").asString());
    }

    private void qualification(Account employee, UUID type, LocalDate expiresOn) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("typeId", type);
        body.put("issuedOn", TODAY.minusYears(2).toString());
        body.put("expiresOn", expiresOn.toString());
        mvc.perform(post("/api/v1/employees/{id}/qualifications", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(hr, "HR_MANAGER", "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated());
    }

    private UUID briefing(List<Account> recipients, LocalDate dueOn) throws Exception {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("title", TestData.unique("Safety instruction"));
        request.put("content", "Wear your helmet.");
        request.put("contactPerson", Map.of("name", "Site office"));
        request.put("audience", Map.of("type", "EMPLOYEES", "employeeIds",
                recipients.stream().map(Account::employeeId).toList()));
        request.put("dueOn", dueOn.toString());
        String manager = api.bearer(hr, "HR_MANAGER", "EMPLOYEE");
        String draft = mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, manager)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(json.readTree(draft).get("id").asString());
        mvc.perform(post("/api/v1/briefings/{id}/publish", id).header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isOk());
        return id;
    }
}
