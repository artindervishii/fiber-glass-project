package com.fiberglassaa.attendance;

import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

/** GET /attendance/events/{id}: the list item for links, inside the caller's attendance scope only. */
class AttendanceEventLookupTest extends AttendanceIntegrationTestBase {

    private static final String EVENT = "/api/v1/attendance/events/{id}";

    @Autowired
    MockMvc mvc;

    @Autowired
    TestTokens tokens;

    Account worker;
    Account supervisor;
    Account outsider;
    UUID workerEvent;
    UUID outsiderEvent;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-26T07:30");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        outsider = data.account("EMPLOYEE");
        data.member(data.team(TestData.unique("Crew"), true), outsider.employeeId());

        workerEvent = eventId(api.sync(worker, located(WORK_START, "2026-11-26T07:00",
                assignedJobSite(worker.employeeId()))));
        outsiderEvent = eventId(api.sync(outsider, located(WORK_START, "2026-11-26T07:05",
                assignedJobSite(outsider.employeeId()))));
    }

    @Test
    void anEventIsTheSameItemAsInTheListForItsSupervisorAndForHr() throws Exception {
        String bearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        String one = api.fetch(bearer, EVENT, workerEvent);
        String list = api.fetch(bearer, "/api/v1/attendance/events?employeeId={id}", worker.employeeId());
        assertThat(read(one, "$").toString()).isEqualTo(read(list, "$.items[0]").toString());
        assertThat(AttendanceTestClient.<String>read(one, "$.id")).isEqualTo(workerEvent.toString());
        assertThat(AttendanceTestClient.<String>read(one, "$.location.status")).isEqualTo("CAPTURED");
        // Viewing someone else's event is audited, as the list is.
        assertThat(count("select count(*) from audit_events where entity_id = ? and action = 'ATTENDANCE_EVENTS_VIEWED'",
                workerEvent)).isEqualTo(1);

        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        assertThat(AttendanceTestClient.<String>read(api.fetch(hr, EVENT, outsiderEvent), "$.employee.id"))
                .isEqualTo(outsider.employeeId().toString());
    }

    @Test
    void outsideTheCallersScopeAnEventIsNotFoundAsIfItDidNotExist() throws Exception {
        String bearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        String outside = api.getRaw(bearer, EVENT, outsiderEvent).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND")).andReturn().getResponse().getContentAsString();
        String unknown = api.getRaw(bearer, EVENT, UUID.randomUUID()).andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<Map<String, Object>>read(outside, "$")).containsKeys("code", "title")
                .containsEntry("detail", AttendanceTestClient.<String>read(unknown, "$.detail"));
        assertThat(count("select count(*) from audit_events where entity_id = ? and action = 'ATTENDANCE_EVENTS_VIEWED'",
                outsiderEvent)).isZero();

        // Own attendance only (an employee) is not enough to open events; neither is an app token.
        api.getRaw(api.employee(worker), EVENT, workerEvent).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get(EVENT, workerEvent).header(HttpHeaders.AUTHORIZATION, TestTokens.bearer(
                        tokens.appAccessToken(supervisor.userId(), supervisor.employeeId(), "SUPERVISOR", "EMPLOYEE"))))
                .andExpect(status().isForbidden());
        mvc.perform(get(EVENT, workerEvent)).andExpect(status().isUnauthorized());
    }

    private static UUID eventId(String synced) {
        return UUID.fromString(read(synced, "$.results[0].eventId"));
    }
}
