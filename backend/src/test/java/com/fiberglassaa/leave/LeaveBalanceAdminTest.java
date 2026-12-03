package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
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

/** The balances list across employees and HR adjustments, which count everywhere a balance is used. */
@IntegrationTest
class LeaveBalanceAdminTest {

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

    Account me;
    Account supervisor;
    Account outsider;
    Account hr;
    UUID team;
    int year;
    int defaultDays;

    @BeforeEach
    void crew() {
        me = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        data.supervisor(team, supervisor.employeeId());
        // A holiday region of their own: planned dates only contain holidays a test adds.
        String region = "ZZ-" + Long.toHexString(System.nanoTime() & 0xfffff).toUpperCase();
        for (Account account : List.of(me, supervisor, outsider, hr)) {
            jdbc.update("update employees set holiday_region = ? where id = ?", region, account.employeeId());
        }
        year = LocalDate.now(ZoneId.of("Europe/Berlin")).getYear() + 1;
        defaultDays = jdbc.queryForObject("select annual_leave_days from company_settings", Integer.class);
    }

    @Test
    void theListShowsBalancesOfTheCallersScope() throws Exception {
        list(hr, Map.of("search", me.employeeNumber()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].employee.id").value(me.employeeId().toString()))
                .andExpect(jsonPath("$.items[0].team.id").value(team.toString()))
                .andExpect(jsonPath("$.items[0].year").value(year))
                .andExpect(jsonPath("$.items[0].entitlementDays").value(defaultDays))
                .andExpect(jsonPath("$.items[0].adjustmentDays").value(0))
                .andExpect(jsonPath("$.items[0].totalDays").value(defaultDays))
                .andExpect(jsonPath("$.items[0].remainingDays").value(defaultDays))
                .andExpect(jsonPath("$.items[0].carryOverExpiresOn").doesNotExist());
        list(hr, Map.of("teamId", team.toString()))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].employee.id").value(me.employeeId().toString()));

        list(supervisor, Map.of("search", me.employeeNumber())).andExpect(jsonPath("$.totalItems").value(1));
        list(supervisor, Map.of("search", outsider.employeeNumber())).andExpect(jsonPath("$.totalItems").value(0));

        list(me, Map.of()).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/leave-balances").param("year", String.valueOf(year)))
                .andExpect(status().isUnauthorized());
        list(hr, Map.of("year", "1999")).andExpect(status().isBadRequest());
    }

    @Test
    void anAdjustmentChangesTheBalanceEverywhereAndIsAudited() throws Exception {
        adjust(hr, me, 2, "Compensation for the Saturday shifts", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlementDays").value(defaultDays))
                .andExpect(jsonPath("$.adjustmentDays").value(2))
                .andExpect(jsonPath("$.totalDays").value(defaultDays + 2))
                .andExpect(jsonPath("$.remainingDays").value(defaultDays + 2));

        mvc.perform(get("/api/v1/me/leave/balance").param("year", String.valueOf(year))
                        .header(HttpHeaders.AUTHORIZATION, bearer(me)))
                .andExpect(jsonPath("$.totalDays").value(defaultDays + 2))
                .andExpect(jsonPath("$.adjustmentDays").value(2));
        list(hr, Map.of("search", me.employeeNumber()))
                .andExpect(jsonPath("$.items[0].adjustmentDays").value(2))
                .andExpect(jsonPath("$.items[0].totalDays").value(defaultDays + 2));

        mvc.perform(get(adjustmentsPath(me)).header(HttpHeaders.AUTHORIZATION, bearer(supervisor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].days").value(2))
                .andExpect(jsonPath("$[0].reason").value("Compensation for the Saturday shifts"))
                .andExpect(jsonPath("$[0].createdByUserId").value(hr.userId().toString()))
                .andExpect(jsonPath("$[0].createdByName").value("Test " + hr.employeeNumber()));
        mvc.perform(get(adjustmentsPath(me)).header(HttpHeaders.AUTHORIZATION, bearer(outsider)))
                .andExpect(status().isForbidden());

        String details = jdbc.queryForObject("select details::text from audit_events where action = "
                + "'LEAVE_BALANCE_ADJUSTED' and subject_employee_id = ?", String.class, me.employeeId());
        assertThat(details).contains("Compensation for the Saturday shifts").contains("\"days\": 2");
    }

    @Test
    void adjustmentsAreCheckedAndOnlyForOthersInScope() throws Exception {
        adjust(hr, me, 0, "Nothing", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("days"));
        adjust(hr, me, 1, " ", null).andExpect(status().isBadRequest());
        adjust(hr, me, 1, "Stale", 7L).andExpect(status().isConflict());
        adjust(hr, me, 1, "Current", 0L).andExpect(status().isOk());
        adjust(supervisor, me, 1, "Not allowed", null).andExpect(status().isForbidden());
        adjust(hr, hr, 1, "Own balance", null).andExpect(status().isForbidden());
        adjust(me, me, 1, "Own balance", null).andExpect(status().isForbidden());
    }

    @Test
    void adjustmentsCountWhenPlanningLeave() throws Exception {
        LocalDate day = LocalDate.of(year, 3, 1).with(TemporalAdjusters.nextOrSame(DayOfWeek.TUESDAY));
        adjust(hr, me, -defaultDays, "Leave paid out", null)
                .andExpect(jsonPath("$.totalDays").value(0));
        preview(day).andExpect(status().isOk()).andExpect(jsonPath("$.shortfallDays").value(1));

        adjust(hr, me, 1, "One day back", null).andExpect(jsonPath("$.remainingDays").value(1));
        preview(day).andExpect(jsonPath("$.shortfallDays").value(0));
    }

    private ResultActions preview(LocalDate day) throws Exception {
        return mvc.perform(post("/api/v1/me/leave-requests/preview").header(HttpHeaders.AUTHORIZATION, bearer(me))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", day.toString(),
                        "endDate", day.toString()))));
    }

    private ResultActions list(Account caller, Map<String, String> params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/v1/leave-balances")
                .header(HttpHeaders.AUTHORIZATION, bearer(caller));
        if (!params.containsKey("year")) {
            request.param("year", String.valueOf(year));
        }
        params.forEach(request::param);
        return mvc.perform(request);
    }

    private ResultActions adjust(Account caller, Account employee, int days, String reason, @Nullable Long version)
            throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("days", days);
        body.put("reason", reason);
        if (version != null) {
            body.put("version", version);
        }
        return mvc.perform(post(adjustmentsPath(employee)).header(HttpHeaders.AUTHORIZATION, bearer(caller))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private String adjustmentsPath(Account employee) {
        return "/api/v1/employees/" + employee.employeeId() + "/leave-balances/" + year + "/adjustments";
    }

    private String bearer(Account account) {
        List<String> roles = jdbc.queryForList("select r.code from user_roles ur join roles r on r.id = ur.role_id "
                + "where ur.user_id = ?", String.class, account.userId());
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(),
                roles.toArray(String[]::new)));
    }
}
