package com.fiberglassaa.leave;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import java.util.List;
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
import tools.jackson.databind.json.JsonMapper;

/**
 * Leave endpoints end to end. Test employees get a holiday region of their own so the dates (relative to
 * today) only contain the holidays a test adds.
 */
@IntegrationTest
class LeaveEndpointsTest {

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

    @Autowired
    LeaveCalendarService leaveCalendar;

    Account me;
    Account supervisor;
    Account outsider;
    Account hr;
    String region;
    LocalDate monday;

    @BeforeEach
    void crew() {
        me = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        data.supervisor(team, supervisor.employeeId());
        jdbc.update("update employees set job_title = 'Site Supervisor' where id = ?", supervisor.employeeId());
        region = "ZZ-" + randomCode();
        for (Account account : List.of(me, supervisor, outsider, hr)) {
            jdbc.update("update employees set holiday_region = ? where id = ?", region, account.employeeId());
        }
        LocalDate today = LocalDate.now(ZoneId.of("Europe/Berlin"));
        monday = today.with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusWeeks(1);
        if (monday.plusDays(11).getYear() != monday.getYear()) {
            monday = monday.plusWeeks(2);
        }
    }

    @Test
    void employeeRequestsLeaveAndSeesItInTheirBalance() throws Exception {
        holiday(monday.plusDays(2), "Testfeiertag");

        mvc.perform(post("/api/v1/me/leave-requests/preview").header(HttpHeaders.AUTHORIZATION, token(me))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(4)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workingDays").value(4))
                .andExpect(jsonPath("$.excludedDates.length()").value(1))
                .andExpect(jsonPath("$.excludedDates[0].date").value(monday.plusDays(2).toString()))
                .andExpect(jsonPath("$.excludedDates[0].reason").value("HOLIDAY"))
                .andExpect(jsonPath("$.excludedDates[0].holidayName").value("Testfeiertag"))
                .andExpect(jsonPath("$.balanceBefore").value(26))
                .andExpect(jsonPath("$.balanceAfter").value(22))
                .andExpect(jsonPath("$.shortfallDays").value(0))
                .andExpect(jsonPath("$.shortenedEndDate").doesNotExist())
                .andExpect(jsonPath("$.overlapping.length()").value(0))
                .andExpect(jsonPath("$.certificateRequired").value(false));

        String id = create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(4),
                "note", "  Moving to the new flat.  "))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requestNumber", matchesPattern("^L-\\d{4}-\\d{4,}$")))
                .andExpect(jsonPath("$.employee.id").value(me.employeeId().toString()))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.workingDays").value(4))
                .andExpect(jsonPath("$.unpaidDays").value(0))
                .andExpect(jsonPath("$.note").value("Moving to the new flat."))
                .andExpect(jsonPath("$.reviewerName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.reviewerJobTitle").value("Site Supervisor"))
                .andExpect(jsonPath("$.cancellable").value(true))
                .andExpect(jsonPath("$.cancellableUntil").doesNotExist())
                .andExpect(jsonPath("$.decidedAt").doesNotExist())
                .andExpect(jsonPath("$.documents.length()").value(0))
                .andReturn().getResponse().getContentAsString().transform(this::id);

        mvc.perform(get("/api/v1/me/leave/balance").param("year", String.valueOf(monday.getYear()))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlementDays").value(26))
                .andExpect(jsonPath("$.carriedOverDays").value(0))
                .andExpect(jsonPath("$.carryOverExpiresOn").doesNotExist())
                .andExpect(jsonPath("$.totalDays").value(26))
                .andExpect(jsonPath("$.pendingDays").value(4))
                .andExpect(jsonPath("$.remainingDays").value(22));
        mvc.perform(get("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(id));
        mvc.perform(get("/api/v1/me/leave-requests").param("status", "APPROVED")
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/me/leave-requests/{id}", id).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(monday.toString()));
        assertThat(leaveCalendar.leaveDays(me.employeeId(), monday, monday.plusDays(4))).hasSize(4)
                .allMatch(LeaveDay::paid);
    }

    @Test
    void shortfallIsRefusedUnlessTakenAsUnpaid() throws Exception {
        setBalance(me, monday.getYear(), 2, 0, null).andExpect(status().isOk());
        Map<String, Object> request = Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(4));

        mvc.perform(post("/api/v1/me/leave-requests/preview").header(HttpHeaders.AUTHORIZATION, token(me))
                        .contentType(MediaType.APPLICATION_JSON).content(body(request)))
                .andExpect(jsonPath("$.workingDays").value(5))
                .andExpect(jsonPath("$.balanceBefore").value(2))
                .andExpect(jsonPath("$.balanceAfter").value(0))
                .andExpect(jsonPath("$.shortfallDays").value(3))
                .andExpect(jsonPath("$.shortenedEndDate").value(monday.plusDays(1).toString()));
        create(me, request)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("LEAVE_INSUFFICIENT_BALANCE"));

        create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(4),
                "takeShortfallAsUnpaid", true))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.workingDays").value(5))
                .andExpect(jsonPath("$.unpaidDays").value(3));
        assertThat(leaveCalendar.leaveDays(me.employeeId(), monday, monday.plusDays(4)))
                .extracting(LeaveDay::paid).containsExactly(true, true, false, false, false);
        mvc.perform(get("/api/v1/me/leave/balance").param("year", String.valueOf(monday.getYear()))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.pendingDays").value(2))
                .andExpect(jsonPath("$.remainingDays").value(0));
    }

    @Test
    void unpaidLeaveNeverTouchesTheBalance() throws Exception {
        setBalance(me, monday.getYear(), 0, 0, null).andExpect(status().isOk());

        create(me, Map.of("type", "UNPAID", "startDate", monday, "endDate", monday.plusDays(1)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.unpaidDays").value(0));

        assertThat(leaveCalendar.leaveDays(me.employeeId(), monday, monday.plusDays(1))).noneMatch(LeaveDay::paid);
    }

    @Test
    void overlappingAndInvalidRangesAreRefused() throws Exception {
        create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(1)))
                .andExpect(status().isCreated());

        create(me, Map.of("type", "SICK", "startDate", monday.plusDays(1), "endDate", monday.plusDays(2)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LEAVE_OVERLAP"));
        mvc.perform(post("/api/v1/me/leave-requests/preview").header(HttpHeaders.AUTHORIZATION, token(me))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("type", "SICK", "startDate", monday.plusDays(1),
                                "endDate", monday.plusDays(2)))))
                .andExpect(jsonPath("$.overlapping.length()").value(1))
                .andExpect(jsonPath("$.overlapping[0].status").value("PENDING"));
        create(me, Map.of("type", "ANNUAL", "startDate", monday.plusDays(8), "endDate", monday.plusDays(7)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("LEAVE_INVALID_RANGE"));
        create(me, Map.of("type", "ANNUAL", "startDate", monday.plusYears(3), "endDate", monday.plusYears(3)))
                .andExpect(jsonPath("$.code").value("LEAVE_INVALID_RANGE"));

        LocalDate saturday = monday.plusDays(5);
        mvc.perform(post("/api/v1/me/leave-requests/preview").header(HttpHeaders.AUTHORIZATION, token(me))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("type", "ANNUAL", "startDate", saturday, "endDate", saturday.plusDays(1)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workingDays").value(0))
                .andExpect(jsonPath("$.excludedDates[*].reason", hasItem("WEEKEND")));
        create(me, Map.of("type", "ANNUAL", "startDate", saturday, "endDate", saturday.plusDays(1)))
                .andExpect(jsonPath("$.code").value("LEAVE_INVALID_RANGE"));
        create(me, Map.of("startDate", monday, "endDate", monday))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("type"));
    }

    @Test
    void pendingCanBeCancelledAndApprovedOnlyBeforeItStarts() throws Exception {
        String id = id(create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday))
                .andReturn().getResponse().getContentAsString());

        cancel(me, id)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.cancellable").value(false));
        cancel(me, id)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LEAVE_NOT_CANCELLABLE"));
        // A cancelled request no longer blocks its days.
        create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday)).andExpect(status().isCreated());

        LeaveTestData leave = new LeaveTestData(jdbc);
        LocalDate lastMonday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.previous(DayOfWeek.MONDAY));
        UUID started = leave.request(me.employeeId(), "ANNUAL", "APPROVED", List.of(lastMonday));
        cancel(me, started.toString()).andExpect(jsonPath("$.code").value("LEAVE_NOT_CANCELLABLE"));

        UUID upcoming = leave.request(me.employeeId(), "ANNUAL", "APPROVED", List.of(monday.plusWeeks(1)));
        mvc.perform(get("/api/v1/me/leave-requests/{id}", upcoming).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.cancellable").value(true))
                .andExpect(jsonPath("$.cancellableUntil").value(monday.plusWeeks(1).minusDays(1).toString()));
        cancel(me, upcoming.toString()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'LEAVE_REQUEST_CANCELLED' and subject_employee_id = ?""",
                Integer.class, me.employeeId())).isEqualTo(2);
    }

    @Test
    void sickLeaveExpectsACertificateDueTheNextWorkingDay() throws Exception {
        holiday(monday.plusDays(3), "Testfeiertag");

        create(me, Map.of("type", "SICK", "startDate", monday, "endDate", monday.plusDays(2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.certificateRequired").value(true))
                // Thursday is a holiday, so the first working day after the sick leave is Friday.
                .andExpect(jsonPath("$.certificateDueOn").value(monday.plusDays(4).toString()));
        create(me, Map.of("type", "ANNUAL", "startDate", monday.plusDays(7), "endDate", monday.plusDays(7)))
                .andExpect(jsonPath("$.certificateRequired").value(false))
                .andExpect(jsonPath("$.certificateDueOn").doesNotExist());
        mvc.perform(get("/api/v1/me/leave/balance").param("year", String.valueOf(monday.getYear()))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.pendingDays").value(1));
    }

    @Test
    void supervisorReviewsOnlyTheirTeamAndNeverTheirOwnRequests() throws Exception {
        String mine = id(create(me, range(monday)).andReturn().getResponse().getContentAsString());
        String foreign = id(create(outsider, range(monday)).andReturn().getResponse().getContentAsString());
        String own = id(create(supervisor, range(monday)).andReturn().getResponse().getContentAsString());

        mvc.perform(get("/api/v1/leave-requests").header(HttpHeaders.AUTHORIZATION, token(supervisor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", hasItem(mine)))
                .andExpect(jsonPath("$.items[*].id", not(hasItem(foreign))));
        mvc.perform(get("/api/v1/leave-requests/{id}", foreign).header(HttpHeaders.AUTHORIZATION, token(supervisor)))
                .andExpect(status().isForbidden());
        decide(supervisor, own, "approve").andExpect(status().isForbidden());
        decide(supervisor, foreign, "approve").andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/leave-requests/{id}/approve", mine).header(HttpHeaders.AUTHORIZATION, token(supervisor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"response\":\"Enjoy!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.response").value("Enjoy!"))
                .andExpect(jsonPath("$.decidedByName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.reviewerName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.decidedAt").exists());
        decide(supervisor, mine, "reject")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        mvc.perform(get("/api/v1/me/leave-requests/{id}", mine).header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.cancellable").value(true))
                .andExpect(jsonPath("$.cancellableUntil").value(monday.minusDays(1).toString()));
        mvc.perform(get("/api/v1/me/leave/balance").param("year", String.valueOf(monday.getYear()))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(jsonPath("$.approvedUpcomingDays").value(1))
                .andExpect(jsonPath("$.pendingDays").value(0));

        // HR rejects the outsider's request; filters narrow the list.
        decide(hr, foreign, "reject").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
        mvc.perform(get("/api/v1/leave-requests").param("employeeId", outsider.employeeId().toString())
                        .header(HttpHeaders.AUTHORIZATION, token(hr)))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].status").value("REJECTED"));
        mvc.perform(get("/api/v1/leave-requests").param("employeeId", outsider.employeeId().toString())
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor)))
                .andExpect(jsonPath("$.totalItems").value(0));
        assertThat(jdbc.queryForList("select action from audit_events where entity_id in (?, ?)", String.class,
                UUID.fromString(mine), UUID.fromString(foreign)))
                .contains("LEAVE_REQUEST_APPROVED", "LEAVE_REQUEST_REJECTED");
    }

    @Test
    void employeesCannotSeeEachOthersLeave() throws Exception {
        String mine = id(create(me, range(monday)).andReturn().getResponse().getContentAsString());

        mvc.perform(get("/api/v1/me/leave-requests/{id}", mine).header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isNotFound());
        cancel(outsider, mine).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/leave-requests/{id}", mine).header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/leave-requests").header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(jsonPath("$.items[*].id", not(hasItem(mine))));
        mvc.perform(get("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/employees/{id}/leave-balances/{year}", me.employeeId(), monday.getYear())
                        .header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isForbidden());
        decide(outsider, mine, "approve").andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/me/leave-requests")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/leave-requests")).andExpect(status().isUnauthorized());
    }

    @Test
    void listsFilterByDateRange() throws Exception {
        LocalDate second = monday.plusWeeks(2);
        LocalDate third = monday.plusWeeks(4);
        String first = id(create(me, Map.of("type", "ANNUAL", "startDate", monday, "endDate", monday.plusDays(1)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String middle = id(create(me, Map.of("type", "ANNUAL", "startDate", second, "endDate", second.plusDays(1)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String last = id(create(me, range(third)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());

        // Management list: requests ending on or after "from" and starting on or before "to".
        listFor(Map.of("from", second.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[*].id", hasItem(middle)))
                .andExpect(jsonPath("$.items[*].id", hasItem(last)));
        listFor(Map.of("to", second.minusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(first));
        listFor(Map.of("from", second.plusDays(1).toString(), "to", third.minusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(middle));
        listFor(Map.of("from", third.plusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        // Own list: the year filter sets both dates, no year sets none.
        long inYear = java.util.stream.Stream.of(monday, second, third)
                .filter(day -> day.getYear() == monday.getYear()).count();
        mvc.perform(get("/api/v1/me/leave-requests").param("year", String.valueOf(monday.getYear()))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(inYear));
        mvc.perform(get("/api/v1/me/leave-requests").param("year", String.valueOf(monday.getYear() - 1))
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/me/leave-requests").param("status", "PENDING")
                        .header(HttpHeaders.AUTHORIZATION, token(me)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3));
    }

    @Test
    void hrEditsBalancesWithVersionsAndAudit() throws Exception {
        int year = monday.getYear() + 1;

        setBalance(me, year, 30, 5, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlementDays").value(30))
                .andExpect(jsonPath("$.carriedOverDays").value(5))
                .andExpect(jsonPath("$.carryOverExpiresOn").value(year + "-03-31"))
                .andExpect(jsonPath("$.totalDays").value(35))
                .andExpect(jsonPath("$.version").value(0));
        setBalance(me, year, 28, 5, 0L).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        setBalance(me, year, 27, 5, 0L).andExpect(status().isConflict());
        setBalance(me, year, 27, 5, null).andExpect(status().isConflict());

        mvc.perform(get("/api/v1/employees/{id}/leave-balances/{year}", me.employeeId(), year)
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlementDays").value(28));
        mvc.perform(put("/api/v1/employees/{id}/leave-balances/{year}", me.employeeId(), year)
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entitlementDays\":40,\"carriedOverDays\":0,\"version\":1}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/employees/{id}/leave-balances/{year}", hr.employeeId(), year)
                        .header(HttpHeaders.AUTHORIZATION, token(hr)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entitlementDays\":40,\"carriedOverDays\":0}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/employees/{id}/leave-balances/{year}", me.employeeId(), 1999)
                        .header(HttpHeaders.AUTHORIZATION, token(hr)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"entitlementDays\":40,\"carriedOverDays\":0}"))
                .andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'LEAVE_BALANCE_UPDATED' and subject_employee_id = ?""",
                Integer.class, me.employeeId())).isEqualTo(2);
    }

    /** HR's management list of {@code me}'s requests with the given query parameters. */
    private ResultActions listFor(Map<String, String> params) throws Exception {
        var request = get("/api/v1/leave-requests").param("employeeId", me.employeeId().toString())
                .header(HttpHeaders.AUTHORIZATION, token(hr));
        params.forEach(request::param);
        return mvc.perform(request);
    }

    private ResultActions create(Account account, Map<String, Object> request) throws Exception {
        return mvc.perform(post("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(account))
                .contentType(MediaType.APPLICATION_JSON).content(body(request)));
    }

    private ResultActions cancel(Account account, String id) throws Exception {
        return mvc.perform(post("/api/v1/me/leave-requests/{id}/cancel", id)
                .header(HttpHeaders.AUTHORIZATION, token(account)));
    }

    private ResultActions decide(Account account, String id, String action) throws Exception {
        return mvc.perform(post("/api/v1/leave-requests/{id}/" + action, id)
                .header(HttpHeaders.AUTHORIZATION, token(account)).contentType(MediaType.APPLICATION_JSON).content("{}"));
    }

    private ResultActions setBalance(Account account, int year, int entitlement, int carriedOver, Long version)
            throws Exception {
        String versionPart = version == null ? "" : ",\"version\":" + version;
        return mvc.perform(put("/api/v1/employees/{id}/leave-balances/{year}", account.employeeId(), year)
                .header(HttpHeaders.AUTHORIZATION, token(hr)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"entitlementDays\":" + entitlement + ",\"carriedOverDays\":" + carriedOver
                        + ",\"note\":\"Contract change\"" + versionPart + "}"));
    }

    private static Map<String, Object> range(LocalDate day) {
        return Map.of("type", "ANNUAL", "startDate", day, "endDate", day);
    }

    private void holiday(LocalDate date, String name) {
        jdbc.update("insert into public_holidays (region, holiday_date, name) values (?, ?, ?) on conflict do nothing",
                region, date, name);
    }

    private String token(Account account) {
        String[] roles = account == supervisor ? new String[] {"SUPERVISOR", "EMPLOYEE"}
                : account == hr ? new String[] {"HR_MANAGER", "EMPLOYEE"} : new String[] {"EMPLOYEE"};
        return bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }

    private String body(Map<String, Object> values) {
        return json.writeValueAsString(values);
    }

    private String id(String response) {
        return (String) json.readValue(response, Map.class).get("id");
    }

    private static String randomCode() {
        String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            code.append(alphabet.charAt(ThreadLocalRandom.current().nextInt(alphabet.length())));
        }
        return code.toString();
    }
}
