package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.jayway.jsonpath.JsonPath;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** GET /leave-calendar: leave days and holidays of the employees whose leave the caller may read. */
@IntegrationTest
class LeaveCalendarEndpointTest {

    private static final String DECEMBER = "/api/v1/leave-calendar?from=2026-12-01&to=2026-12-31";

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    Account worker;
    Account berliner;
    Account supervisor;
    Account outsider;
    UUID team;
    UUID otherTeam;

    @BeforeEach
    void setUp() {
        worker = data.account("EMPLOYEE");
        berliner = data.account("EMPLOYEE");
        jdbc.update("update employees set holiday_region = 'DE-BE' where id = ?", berliner.employeeId());
        supervisor = data.account("EMPLOYEE", "SUPERVISOR");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.member(team, berliner.employeeId());
        data.supervisor(team, supervisor.employeeId());
        data.member(otherTeam, outsider.employeeId());

        LeaveTestData leave = new LeaveTestData(jdbc);
        leave.request(worker.employeeId(), "SICK", "APPROVED", List.of(day(1), day(2)));
        leave.request(worker.employeeId(), "ANNUAL", "PENDING", List.of(day(7)));
        leave.request(worker.employeeId(), "ANNUAL", "REJECTED", List.of(day(8)));
        leave.request(worker.employeeId(), "ANNUAL", "CANCELLED", List.of(day(9)));
        leave.request(worker.employeeId(), "UNPAID", "APPROVED", List.of(LocalDate.of(2027, 1, 4)));
        leave.request(outsider.employeeId(), "ANNUAL", "APPROVED", List.of(day(14)));
    }

    @Test
    void aSupervisorSeesTheirTeamsLeaveWithTypesAndTheRegionsHolidays() throws Exception {
        String body = fetch(bearer(supervisor, "EMPLOYEE", "SUPERVISOR"), DECEMBER);

        assertThat(JsonPath.<List<String>>read(body, "$.items[*].employee.id")).containsExactlyInAnyOrder(
                worker.employeeId().toString(), berliner.employeeId().toString(), supervisor.employeeId().toString());
        String workerRow = "$.items[?(@.employee.id == '" + worker.employeeId() + "')]";
        assertThat(JsonPath.<List<String>>read(body, workerRow + ".days[*].date"))
                .containsExactly("2026-12-01", "2026-12-02", "2026-12-07");
        assertThat(JsonPath.<List<String>>read(body, workerRow + ".days[*].type"))
                .containsExactly("SICK", "SICK", "ANNUAL");
        assertThat(JsonPath.<List<String>>read(body, workerRow + ".days[*].status"))
                .containsExactly("APPROVED", "APPROVED", "PENDING");
        assertThat(JsonPath.<List<String>>read(body, workerRow + ".team.id")).containsExactly(team.toString());
        assertThat(JsonPath.<List<String>>read(body, "$.holidays[*].region")).containsExactly("DE-BE", "DE-SN");
        assertThat(JsonPath.<List<String>>read(body, "$.holidays[1].holidays[*].date"))
                .containsExactly("2026-12-25", "2026-12-26");
        assertThat(JsonPath.<List<Object>>read(body, "$.holidays[0].holidays")).isEmpty();
        assertThat(JsonPath.<String>read(body, "$.from")).isEqualTo("2026-12-01");
        assertThat(JsonPath.<Integer>read(body, "$.totalItems")).isEqualTo(3);
    }

    @Test
    void aTeamFilterNeverWidensTheScope() throws Exception {
        String bearer = bearer(supervisor, "EMPLOYEE", "SUPERVISOR");

        assertThat(JsonPath.<List<String>>read(fetch(bearer, DECEMBER + "&teamId=" + team), "$.items[*].employee.id"))
                .containsExactlyInAnyOrder(worker.employeeId().toString(), berliner.employeeId().toString());
        assertThat(JsonPath.<Integer>read(fetch(bearer, DECEMBER + "&teamId=" + otherTeam), "$.totalItems")).isZero();
    }

    @Test
    void companyWideReadersSeeOtherTeams() throws Exception {
        String body = fetch(bearer(data.account("HR_MANAGER"), "HR_MANAGER"), DECEMBER + "&teamId=" + otherTeam);

        assertThat(JsonPath.<List<String>>read(body, "$.items[0].days[*].date")).containsExactly("2026-12-14");
        assertThat(JsonPath.<Boolean>read(body, "$.items[0].days[0].paid")).isTrue();
    }

    @Test
    void employeesWithoutManagementPermissionsAndAnonymousCallersAreRefused() throws Exception {
        perform(bearer(worker, "EMPLOYEE"), DECEMBER)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get(DECEMBER)).andExpect(status().isUnauthorized());
    }

    @Test
    void thePeriodIsCheckedAndLimitedToTwoMonths() throws Exception {
        String hr = bearer(data.account("HR_MANAGER"), "HR_MANAGER");

        perform(hr, "/api/v1/leave-calendar?from=2026-12-01&to=2027-01-31&size=1").andExpect(status().isOk());
        perform(hr, "/api/v1/leave-calendar?from=2026-12-01&to=2027-02-01")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LARGE"));
        perform(hr, "/api/v1/leave-calendar?from=2026-12-31&to=2026-12-01")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
    }

    private static LocalDate day(int dayOfDecember) {
        return LocalDate.of(2026, 12, dayOfDecember);
    }

    private String bearer(Account account, String... roles) {
        return TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }

    private ResultActions perform(String bearer, String url) throws Exception {
        return mvc.perform(get(url).header(HttpHeaders.AUTHORIZATION, bearer));
    }

    private String fetch(String bearer, String url) throws Exception {
        return perform(bearer, url).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }
}
