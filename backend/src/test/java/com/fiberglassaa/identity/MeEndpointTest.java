package com.fiberglassaa.identity;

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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@IntegrationTest
class MeEndpointTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    @Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void profileShowsTeamSupervisorContractAndCompany() throws Exception {
        Account me = data.account("EMPLOYEE");
        Account boss = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew 4"), true);
        data.member(team, me.employeeId());
        data.supervisor(team, boss.employeeId());
        Tokens tokens = auth.login(me.email(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(me.userId().toString()))
                .andExpect(jsonPath("$.employeeId").value(me.employeeId().toString()))
                .andExpect(jsonPath("$.team.id").value(team.toString()))
                .andExpect(jsonPath("$.supervisor.id").value(boss.employeeId().toString()))
                .andExpect(jsonPath("$.contractedWeeklyMinutes").value(2400))
                .andExpect(jsonPath("$.contractedWorkDays.length()").value(5))
                .andExpect(jsonPath("$.company.name").value("fiberglass-aa GmbH"))
                .andExpect(jsonPath("$.company.city").value("Leipzig"))
                .andExpect(jsonPath("$.timeZone").value("Europe/Berlin"))
                .andExpect(jsonPath("$.roles[0]").value("EMPLOYEE"))
                .andExpect(jsonPath("$.notificationPreferences.quietHours.start").value("20:00"))
                .andExpect(jsonPath("$.phone").doesNotExist());
    }

    @Test
    void preferencesAreSavedAndReturned() throws Exception {
        Account me = data.account("EMPLOYEE");
        Tokens tokens = auth.login(me.email(), TestData.PASSWORD);
        String body = """
                {"language":"sq","notificationPreferences":{"leaveUpdates":true,"correctionUpdates":false,
                 "clockOutReminders":true,"companyNews":false,"syncProblems":true,
                 "quietHours":{"enabled":true,"start":"21:30","end":"06:00"}}}""";

        mvc.perform(put("/api/v1/me/preferences").header(HttpHeaders.AUTHORIZATION, tokens.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("sq"));
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(jsonPath("$.language").value("sq"))
                .andExpect(jsonPath("$.notificationPreferences.correctionUpdates").value(false))
                .andExpect(jsonPath("$.notificationPreferences.quietHours.start").value("21:30"));
        // Stored as the local time the employee chose, independent of the server's time zone.
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
                "select quiet_hours_start::text from user_preferences where user_id = ?", String.class, me.userId()))
                .isEqualTo("21:30:00");
        mvc.perform(put("/api/v1/me/preferences").header(HttpHeaders.AUTHORIZATION, tokens.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("\"sq\"", "\"fr\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("language"));
    }

    @Test
    void accountWithoutEmployeeHasNoProfile() throws Exception {
        String email = TestData.unique("ops") + "@example.test";
        data.userWithoutEmployee(email, "ADMIN");
        Tokens tokens = auth.login(email, TestData.PASSWORD);

        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, tokens.bearer()))
                .andExpect(status().isForbidden());
    }
}
