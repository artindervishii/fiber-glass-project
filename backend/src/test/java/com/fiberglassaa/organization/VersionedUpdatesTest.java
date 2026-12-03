package com.fiberglassaa.organization;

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
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/**
 * The dashboard edits a record, keeps the returned copy and edits again: each answer carries the version just
 * stored, and a copy that was overtaken is refused with CONFLICT.
 */
@IntegrationTest
class VersionedUpdatesTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    AuthTestClient auth;

    Tokens admin;

    @BeforeEach
    void signIn() throws Exception {
        admin = auth.dashboardLogin(data.account("SUPER_ADMIN").email(), TestData.PASSWORD);
    }

    @Test
    void teamsProjectsJobSitesAndRolesAnswerWithTheStoredVersion() throws Exception {
        Map<String, Object> team = created(post("/api/v1/teams"), Map.of("name", TestData.unique("Crew")));
        editTwiceThenStale("/api/v1/teams/{id}", team, Map.of("name", TestData.unique("Crew"), "active", true));

        String code = TestData.unique("V").replaceAll("[^A-Za-z0-9]", "");
        Map<String, Object> project = created(post("/api/v1/projects"), Map.of("code", code, "name", "Versioned"));
        editTwiceThenStale("/api/v1/projects/{id}", project, Map.of("name", "Versioned", "status", "ACTIVE"));

        Map<String, Object> site = created(post("/api/v1/job-sites"),
                Map.of("projectId", project.get("id"), "name", TestData.unique("Lot")));
        editTwiceThenStale("/api/v1/job-sites/{id}", site, Map.of("name", TestData.unique("Lot"), "active", true));

        Map<String, Object> role = created(post("/api/v1/roles"), Map.of("code",
                "R" + code.toUpperCase(), "name", "Versioned role", "permissions", List.of("employees.read.team")));
        editTwiceThenStale("/api/v1/roles/{id}", role, Map.of("name", "Versioned role",
                "permissions", List.of("employees.read.team", "leave.read.team")));
    }

    @Test
    void employeesSchedulesAssignmentsAndCompanySettingsRefuseAnOutdatedCopy() throws Exception {
        Account employee = data.account("EMPLOYEE");
        Map<String, Object> stored = read(mvc.perform(get("/api/v1/employees/{id}", employee.employeeId())
                .header(HttpHeaders.AUTHORIZATION, admin.bearer())).andExpect(status().isOk()));
        @SuppressWarnings("unchecked")
        Map<String, Object> schedule = (Map<String, Object>) stored.get("workSchedule");
        Map<String, Object> person = new HashMap<>();
        person.put("firstName", stored.get("firstName"));
        person.put("lastName", "Versioned");
        person.put("timeZone", stored.get("timeZone"));
        person.put("holidayRegion", stored.get("holidayRegion"));
        person.put("workScheduleId", schedule.get("id"));
        editTwiceThenStale("/api/v1/employees/{id}", stored, person);

        List<Map<String, Object>> days = List.of(Map.of("dayOfWeek", "MONDAY", "targetMinutes", 480));
        Map<String, Object> created = created(post("/api/v1/work-schedules"),
                Map.of("name", TestData.unique("Shift"), "days", days));
        editTwiceThenStale("/api/v1/work-schedules/{id}", created,
                Map.of("name", TestData.unique("Shift"), "active", true, "days", days));

        String code = TestData.unique("A").replaceAll("[^A-Za-z0-9]", "");
        Map<String, Object> project = created(post("/api/v1/projects"), Map.of("code", code, "name", "Assigned"));
        Map<String, Object> assignment = created(post("/api/v1/employee-assignments"), Map.of(
                "employeeId", employee.employeeId(), "projectId", project.get("id"), "validFrom", "2026-01-05"));
        editTwiceThenStale("/api/v1/employee-assignments/{id}", assignment,
                Map.of("validFrom", "2026-01-05", "validTo", LocalDate.of(2026, 12, 31).toString()));

        Map<String, Object> settings = read(mvc.perform(get("/api/v1/company-settings")
                .header(HttpHeaders.AUTHORIZATION, admin.bearer())).andExpect(status().isOk()));
        settings.remove("updatedAt");
        settings.remove("logo");
        Map<String, Object> saved = read(send(put("/api/v1/company-settings"), settings).andExpect(status().isOk()));
        assertThat(((Number) saved.get("version")).longValue())
                .isEqualTo(((Number) settings.get("version")).longValue() + 1);
        send(put("/api/v1/company-settings"), settings).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    private void editTwiceThenStale(String path, Map<String, Object> created, Map<String, Object> changes)
            throws Exception {
        long first = ((Number) created.get("version")).longValue();
        Map<String, Object> body = new HashMap<>(changes);
        body.put("version", first);
        Map<String, Object> once = read(send(put(path, created.get("id")), body).andExpect(status().isOk()));
        assertThat(((Number) once.get("version")).longValue()).as(path).isEqualTo(first + 1);

        body.put("version", once.get("version"));
        Map<String, Object> twice = read(send(put(path, created.get("id")), body).andExpect(status().isOk()));
        assertThat(((Number) twice.get("version")).longValue()).as(path).isEqualTo(first + 2);

        body.put("version", once.get("version"));
        send(put(path, created.get("id")), body).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    private Map<String, Object> created(MockHttpServletRequestBuilder request, Map<String, Object> body)
            throws Exception {
        return read(send(request, body).andExpect(status().isCreated()));
    }

    private ResultActions send(MockHttpServletRequestBuilder request, Map<String, Object> body) throws Exception {
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, admin.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> read(ResultActions result) throws Exception {
        return json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
    }
}
