package com.fiberglassaa.organization;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class OrganizationEndpointsTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    @Autowired
    JsonMapper json;

    @Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void adminSetsUpAJobSiteAndTheEmployeeSeesIt() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        Account worker = data.account("EMPLOYEE");

        String project = id(mvc.perform(post("/api/v1/projects").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + TestData.unique("P") + "\",\"name\":\"FTTH Leipzig-Gohlis\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString());
        String site = id(mvc.perform(post("/api/v1/job-sites").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("projectId", project, "name", "Lot 3",
                                "addressLine", "Georg-Schumann-Straße 118", "postalCode", "04155", "city", "Leipzig",
                                "latitude", 51.361, "longitude", 12.364))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        mvc.perform(post("/api/v1/employee-assignments").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("employeeId", worker.employeeId(), "projectId", project,
                                "jobSiteId", site, "validFrom", "2026-01-01"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jobSite.id").value(site));

        Tokens workerTokens = auth.login(worker.email(), TestData.PASSWORD);
        mvc.perform(get("/api/v1/me/job-sites").header(HttpHeaders.AUTHORIZATION, workerTokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(site))
                .andExpect(jsonPath("$[0].address").value("Georg-Schumann-Straße 118"))
                .andExpect(jsonPath("$[0].assignedToday").value(true));
        mvc.perform(get("/api/v1/projects").header(HttpHeaders.AUTHORIZATION, workerTokens.bearer()))
                .andExpect(status().isForbidden());
    }

    @Test
    void assignmentToASiteOfAnotherProjectIsRejected() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        Account worker = data.account("EMPLOYEE");
        var projectA = data.project(TestData.unique("A"), "ACTIVE");
        var siteOfB = data.jobSite(data.project(TestData.unique("B"), "ACTIVE"), "B site", true);

        mvc.perform(post("/api/v1/employee-assignments").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("employeeId", worker.employeeId(), "projectId", projectA,
                                "jobSiteId", siteOfB, "validFrom", "2026-01-01"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("jobSiteId"));
    }

    @Test
    void companySettingsUseOptimisticLocking() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        String current = mvc.perform(get("/api/v1/company-settings").header(HttpHeaders.AUTHORIZATION, admin.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.locationRequiredToStart").value(true))
                .andExpect(jsonPath("$.leave.sickCertificateDueWorkingDays").value(1))
                .andReturn().getResponse().getContentAsString();
        @SuppressWarnings("unchecked")
        Map<String, Object> settings = json.readValue(current, Map.class);
        settings.remove("updatedAt");
        settings.put("version", ((Number) settings.get("version")).longValue() + 7);

        mvc.perform(put("/api/v1/company-settings").header(HttpHeaders.AUTHORIZATION, admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(settings)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(get("/api/v1/company-settings").header(HttpHeaders.AUTHORIZATION,
                        auth.dashboardLogin(data.account("EMPLOYEE").email(), TestData.PASSWORD).bearer()))
                .andExpect(status().isForbidden());
    }

    @Test
    void schedulesAndHolidaysAreManagedByHr() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        String name = TestData.unique("Part time");
        try {
            createScheduleAndHoliday(hr, name);
        } finally {
            // Other tests share this database; leave no extra schedule behind.
            jdbc.update("delete from work_schedules where name = ?", name);
        }
    }

    private void createScheduleAndHoliday(Tokens hr, String name) throws Exception {
        mvc.perform(post("/api/v1/work-schedules").header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\",\"days\":[{\"dayOfWeek\":\"MONDAY\",\"targetMinutes\":360},"
                                + "{\"dayOfWeek\":\"TUESDAY\",\"targetMinutes\":360}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.weeklyMinutes").value(720))
                .andExpect(jsonPath("$.days.length()").value(7))
                .andExpect(jsonPath("$.days[6].dayOfWeek").value("SUNDAY"));
        mvc.perform(post("/api/v1/work-schedules").header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "-2\",\"days\":[{\"dayOfWeek\":\"MONDAY\",\"targetMinutes\":360},"
                                + "{\"dayOfWeek\":\"MONDAY\",\"targetMinutes\":120}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("days[1].dayOfWeek"));

        String holiday = id(mvc.perform(post("/api/v1/public-holidays").header(HttpHeaders.AUTHORIZATION, hr.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"region\":\"DE-ZZ\",\"date\":\"2026-06-04\",\"name\":\"Fronleichnam\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        mvc.perform(get("/api/v1/public-holidays").param("region", "DE-ZZ").param("year", "2026")
                        .header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(jsonPath("$[0].name").value("Fronleichnam"));
        mvc.perform(get("/api/v1/public-holidays").param("year", "2027").header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(jsonPath("$.length()").value(11));
        mvc.perform(delete("/api/v1/public-holidays/{id}", holiday).header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(status().isNoContent());
    }

    @Test
    void auditTrailIsReadableWithAuditPermissionOnly() throws Exception {
        Account hrAccount = data.account("HR_MANAGER", "EMPLOYEE");
        Tokens hr = auth.dashboardLogin(hrAccount.email(), TestData.PASSWORD);
        Account employee = data.account("EMPLOYEE");
        mvc.perform(post("/api/v1/employees/{id}/reset-password", employee.employeeId())
                .header(HttpHeaders.AUTHORIZATION, hr.bearer())).andExpect(status().isOk());

        mvc.perform(get("/api/v1/audit-events").param("subjectEmployeeId", employee.employeeId().toString())
                        .header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].action").value("PASSWORD_RESET"))
                .andExpect(jsonPath("$.items[0].actorName").value("Test " + hrAccount.employeeNumber()));
        mvc.perform(get("/api/v1/audit-events").header(HttpHeaders.AUTHORIZATION,
                        auth.dashboardLogin(data.account("EMPLOYEE").email(), TestData.PASSWORD).bearer()))
                .andExpect(status().isForbidden());
    }

    private String id(String body) {
        return (String) json.readValue(body, Map.class).get("id");
    }
}
