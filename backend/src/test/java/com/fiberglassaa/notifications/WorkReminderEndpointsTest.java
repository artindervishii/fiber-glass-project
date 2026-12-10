package com.fiberglassaa.notifications;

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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/**
 * The endpoints behind work reminders: start and end times on work schedules (schedules.manage), the company's
 * reminder settings (settings.manage) and the worker's own switch, with validation, 401 and 403.
 */
@IntegrationTest
class WorkReminderEndpointsTest {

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
    void scheduleTimesAreSavedPerWorkingDayAndAbsentWhereNotSet() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        String name = TestData.unique("Shifts");
        try {
            String created = send(hr, post("/api/v1/work-schedules"), Map.of("name", name, "days", List.of(
                    day("MONDAY", 480, "07:00", "15:30"),
                    day("TUESDAY", 480, "22:00", "06:00"),
                    day("WEDNESDAY", 480, null, null))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.days[0].startTime").value("07:00"))
                    .andExpect(jsonPath("$.days[0].endTime").value("15:30"))
                    .andExpect(jsonPath("$.days[1].startTime").value("22:00"))
                    .andExpect(jsonPath("$.days[1].endTime").value("06:00"))
                    .andExpect(jsonPath("$.days[2].targetMinutes").value(480))
                    .andExpect(jsonPath("$.days[2].startTime").doesNotExist())
                    .andExpect(jsonPath("$.days[2].endTime").doesNotExist())
                    .andExpect(jsonPath("$.days[6].startTime").doesNotExist())
                    .andReturn().getResponse().getContentAsString();
            String id = JsonPath.read(created, "$.id");
            int version = JsonPath.read(created, "$.version");

            // Removing the times turns the reminders off for that day.
            Map<String, Object> update = new LinkedHashMap<>();
            update.put("name", name);
            update.put("active", true);
            update.put("version", version);
            update.put("days", List.of(day("MONDAY", 480, null, null), day("TUESDAY", 480, "21:00", "05:00")));
            send(hr, put("/api/v1/work-schedules/{id}", id), update)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.days[0].startTime").doesNotExist())
                    .andExpect(jsonPath("$.days[1].startTime").value("21:00"));
            mvc.perform(get("/api/v1/work-schedules/{id}", id).header(HttpHeaders.AUTHORIZATION, hr.bearer()))
                    .andExpect(jsonPath("$.days[1].endTime").value("05:00"));
        } finally {
            jdbc.update("delete from work_schedules where name = ?", name);
        }
    }

    @Test
    void scheduleTimesAreValidated() throws Exception {
        Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
        rejected(hr, day("MONDAY", 480, "07:00", null), "days[0].endTime", "REQUIRED");
        rejected(hr, day("MONDAY", 480, null, "15:00"), "days[0].startTime", "REQUIRED");
        rejected(hr, day("MONDAY", 480, "07:00", "07:00"), "days[0].endTime", "INVALID");
        rejected(hr, day("MONDAY", 0, "07:00", "15:00"), "days[0].startTime", "NOT_ALLOWED");
        rejected(hr, day("MONDAY", 480, "7:00", "15:00"), "days[0].startTime", "INVALID_FORMAT");
        rejected(hr, day("MONDAY", 480, "07:00", "24:00"), "days[0].endTime", "INVALID_FORMAT");
    }

    @Test
    void schedulesNeedSignInAndSchedulesManage() throws Exception {
        Map<String, Object> body = Map.of("name", TestData.unique("Nope"), "days",
                List.of(day("MONDAY", 480, "07:00", "15:00")));
        send(null, post("/api/v1/work-schedules"), body).andExpect(status().isUnauthorized());
        Tokens worker = auth.login(data.account("EMPLOYEE").email(), TestData.PASSWORD);
        send(worker, post("/api/v1/work-schedules"), body).andExpect(status().isForbidden());
        Tokens supervisor = auth.dashboardLogin(data.account("SUPERVISOR").email(), TestData.PASSWORD);
        send(supervisor, post("/api/v1/work-schedules"), body).andExpect(status().isForbidden());
    }

    @Test
    void theCompanyReminderSettingsAreEditedWithSettingsManageOnly() throws Exception {
        Tokens admin = auth.dashboardLogin(data.account("ADMIN").email(), TestData.PASSWORD);
        try {
            Map<String, Object> settings = settings(admin);
            org.assertj.core.api.Assertions.assertThat(settings.get("workReminders"))
                    .isEqualTo(Map.of("enabled", true, "followUpMinutes", 15));

            settings.put("workReminders", Map.of("enabled", false, "followUpMinutes", 30));
            settings = save(admin, settings).andExpect(status().isOk())
                    .andExpect(jsonPath("$.workReminders.enabled").value(false))
                    .andExpect(jsonPath("$.workReminders.followUpMinutes").value(30))
                    .andReturn().getResponse().getContentAsString().transform(this::readMap);

            // Absent: unchanged (dashboards from before the reminders keep working).
            settings.remove("workReminders");
            save(admin, settings).andExpect(status().isOk())
                    .andExpect(jsonPath("$.workReminders.enabled").value(false))
                    .andExpect(jsonPath("$.workReminders.followUpMinutes").value(30));

            Map<String, Object> current = settings(admin);
            current.put("workReminders", Map.of("enabled", true, "followUpMinutes", 2));
            save(admin, current).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("workReminders.followUpMinutes"));

            Tokens hr = auth.dashboardLogin(data.account("HR_MANAGER").email(), TestData.PASSWORD);
            current.put("workReminders", Map.of("enabled", true, "followUpMinutes", 20));
            save(hr, current).andExpect(status().isForbidden());
            save(null, current).andExpect(status().isUnauthorized());
        } finally {
            // Other tests share this database and expect the defaults.
            jdbc.update("""
                    update company_settings set work_reminders_enabled = true, work_reminder_follow_up_minutes = 15
                    where id = 1""");
        }
    }

    @Test
    void theWorkerSwitchesTheirOwnRemindersOffAndOlderAppsLeaveItAlone() throws Exception {
        Account me = data.account("EMPLOYEE");
        Tokens tokens = auth.login(me.email(), TestData.PASSWORD);
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.notificationPreferences.workReminders").value(true));
        String body = """
                {"language":"de","notificationPreferences":{"leaveUpdates":true,"correctionUpdates":true,
                 "clockOutReminders":true,"companyNews":true,"syncProblems":true,"workReminders":false,
                 "quietHours":{"enabled":false,"start":"20:00","end":"05:30"}}}""";

        preferences(tokens, body).andExpect(status().isOk())
                .andExpect(jsonPath("$.notificationPreferences.workReminders").value(false));
        // An app that does not know the switch yet sends no value: the worker's choice stays.
        preferences(tokens, body.replace("\"workReminders\":false,", "")).andExpect(status().isOk())
                .andExpect(jsonPath("$.notificationPreferences.workReminders").value(false));
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.notificationPreferences.workReminders").value(false));
    }

    // --- helpers -----------------------------------------------------------------------------------------------

    private static Map<String, Object> day(String dayOfWeek, int minutes, String start, String end) {
        Map<String, Object> day = new LinkedHashMap<>();
        day.put("dayOfWeek", dayOfWeek);
        day.put("targetMinutes", minutes);
        if (start != null) {
            day.put("startTime", start);
        }
        if (end != null) {
            day.put("endTime", end);
        }
        return day;
    }

    private void rejected(Tokens hr, Map<String, Object> day, String field, String code) throws Exception {
        send(hr, post("/api/v1/work-schedules"), Map.of("name", TestData.unique("Invalid"), "days", List.of(day)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field))
                .andExpect(jsonPath("$.fieldErrors[0].code").value(code));
    }

    private ResultActions send(Tokens tokens,
                                   org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
                                   Map<String, Object> body) throws Exception {
        if (tokens != null) {
            request.header(HttpHeaders.AUTHORIZATION, tokens.bearer());
        }
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private Map<String, Object> settings(Tokens admin) throws Exception {
        Map<String, Object> settings = readMap(mvc.perform(get("/api/v1/company-settings")
                        .header(HttpHeaders.AUTHORIZATION, admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        settings.remove("updatedAt");
        settings.remove("logo");
        return settings;
    }

    private ResultActions save(Tokens tokens, Map<String, Object> settings) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>(settings);
        body.remove("updatedAt");
        body.remove("logo");
        return send(tokens, put("/api/v1/company-settings"), body);
    }

    private ResultActions preferences(Tokens tokens, String body) throws Exception {
        return mvc.perform(put("/api/v1/me/preferences").header(HttpHeaders.AUTHORIZATION, tokens.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> readMap(String body) {
        return json.readValue(body, LinkedHashMap.class);
    }
}
