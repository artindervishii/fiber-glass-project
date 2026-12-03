package com.fiberglassaa.dashboard;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** GET /attendance/map: recorded start/stop points of a day, within the caller's attendance scope, audited. */
class AttendanceMapTest extends AttendanceIntegrationTestBase {

    private static final String MAP = "/api/v1/attendance/map";

    Account worker;
    Account offline;
    Account supervisor;
    Account outsider;
    UUID site;
    String reviewer;

    @BeforeEach
    void setUp() throws Exception {
        worker = data.account("EMPLOYEE");
        offline = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.member(team, offline.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
        UUID offlineSite = assignedJobSite(offline.employeeId());
        UUID outsiderSite = assignedJobSite(outsider.employeeId());

        clock.setBerlin("2026-11-26T15:31");
        api.sync(worker, located(WORK_START, "2026-11-26T07:05", site), located(WORK_STOP, "2026-11-26T15:30"));
        clock.setBerlin("2026-11-27T07:13");
        api.sync(worker, located(WORK_START, "2026-11-27T07:12", site));
        api.sync(outsider, located(WORK_START, "2026-11-27T07:00", outsiderSite));
        clock.setBerlin("2026-11-27T09:31");
        api.sync(worker, event(BREAK_START, "2026-11-27T09:30"));
        // Started offline without a location and sent hours later.
        clock.setBerlin("2026-11-27T11:44");
        Map<String, Object> start = event(WORK_START, "2026-11-27T06:50");
        start.put("jobSiteId", offlineSite.toString());
        start.put("location", Map.of("status", "UNAVAILABLE"));
        api.sync(offline, start);
        // Tokens are checked against the moved clock: issue the reviewer's last.
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    @Test
    void theDayShowsRecordedPointsOfEmployeesInScope() throws Exception {
        String map = api.fetch(reviewer, MAP + "?date=2026-11-27");
        assertThat(AttendanceTestClient.<String>read(map, "$.date")).isEqualTo("2026-11-27");
        assertThat(AttendanceTestClient.<List<String>>read(map, "$.items[*].employee.id"))
                .containsExactlyInAnyOrder(worker.employeeId().toString(), offline.employeeId().toString());

        Map<String, Object> working = entry(map, worker);
        assertThat(working).containsEntry("state", "ON_BREAK").containsEntry("workDate", "2026-11-27")
                .containsEntry("workedMinutes", 138).containsEntry("needsReview", false).doesNotContainKey("stop");
        assertThat(AttendanceTestClient.<Object>read(map, path(worker, "start.latitude")).toString())
                .contains("51.36121");
        assertThat(AttendanceTestClient.<Object>read(map, path(worker, "start.eventStatus")).toString())
                .contains("ACCEPTED");
        assertThat(AttendanceTestClient.<Object>read(map, path(worker, "start.syncedLate")).toString())
                .contains("false");
        assertThat(AttendanceTestClient.<Object>read(map, path(worker, "jobSite.id")).toString())
                .contains(site.toString());

        Map<String, Object> late = entry(map, offline);
        assertThat(late).containsEntry("state", "WORKING").containsEntry("needsReview", true);
        assertThat(AttendanceTestClient.<Object>read(map, path(offline, "start.locationStatus")).toString())
                .contains("UNAVAILABLE");
        assertThat(AttendanceTestClient.<Object>read(map, path(offline, "start.syncedLate")).toString())
                .contains("true");
        assertThat(AttendanceTestClient.<Object>read(map, path(offline, "start.eventStatus")).toString())
                .contains("NEEDS_REVIEW");
        assertThat(AttendanceTestClient.<Object>read(map, path(offline, "start")).toString())
                .doesNotContain("latitude");

        assertThat(AttendanceTestClient.<List<String>>read(map, "$.jobSites[*].address"))
                .contains("Georg-Schumann-Straße 118, Leipzig");
        assertThat(AttendanceTestClient.<List<String>>read(map, "$.jobSites[*].project.name")).hasSize(2);

        String yesterday = api.fetch(reviewer, MAP + "?date=2026-11-26");
        assertThat(AttendanceTestClient.<List<String>>read(yesterday, "$.items[*].state")).containsExactly("ENDED");
        assertThat(AttendanceTestClient.<String>read(yesterday, "$.items[0].stop.at")).isEqualTo("2026-11-26T14:30:00Z");

        String bySite = api.fetch(reviewer, MAP + "?date=2026-11-27&jobSiteId=" + site);
        assertThat(AttendanceTestClient.<List<String>>read(bySite, "$.items[*].employee.id"))
                .containsExactly(worker.employeeId().toString());

        String audited = jdbc.queryForObject("""
                select details::text from audit_events where action = 'ATTENDANCE_MAP_VIEWED' and actor_user_id = ?
                order by occurred_at desc, id desc limit 1""", String.class, supervisor.userId());
        assertThat(audited).contains("\"sessions\": 1").doesNotContain("51.36").doesNotContain("latitude");
    }

    @Test
    void theDefaultDayIsTodayAndOnlyAttendanceReadersMaySeeTheMap() throws Exception {
        String today = api.fetch(api.bearer(data.account("HR_MANAGER"), "HR_MANAGER"), MAP);
        assertThat(AttendanceTestClient.<String>read(today, "$.date")).isEqualTo("2026-11-27");
        assertThat(AttendanceTestClient.<List<String>>read(today, "$.items[*].employee.id"))
                .contains(worker.employeeId().toString(), offline.employeeId().toString(),
                        outsider.employeeId().toString());

        api.getRaw(api.employee(worker), MAP).andExpect(status().isForbidden());
        api.getRaw(api.bearer(data.account("PAYROLL"), "PAYROLL"), MAP + "?teamId=" + UUID.randomUUID())
                .andExpect(status().isOk());
        api.getRaw("", MAP).andExpect(status().isUnauthorized());
    }

    private static Map<String, Object> entry(String map, Account account) {
        List<Map<String, Object>> rows = AttendanceTestClient.read(map,
                "$.items[?(@.employee.id=='" + account.employeeId() + "')]");
        assertThat(rows).hasSize(1);
        return rows.getFirst();
    }

    private static String path(Account account, String field) {
        return "$.items[?(@.employee.id=='" + account.employeeId() + "')]." + field;
    }
}
