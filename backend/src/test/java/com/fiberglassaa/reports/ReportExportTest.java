package com.fiberglassaa.reports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import com.fiberglassaa.identity.RolePermissionService;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MvcResult;

/** GET /reports/*.csv: same scope as the lists, coordinates only for attendance readers, audited, injection-safe. */
class ReportExportTest extends AttendanceIntegrationTestBase {

    private static final String NOVEMBER = "?from=2026-11-01&to=2026-11-30";

    /** Seven digits: apart from the app's yearly counter (four digits) and other tests' random six-digit numbers. */
    private static final AtomicInteger LEAVE_NUMBERS = new AtomicInteger(7_000_000);

    @Autowired
    RolePermissionService rolePermissions;

    Account worker;
    Account supervisor;
    Account outsider;
    UUID team;
    String customRole;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.member(otherTeam, outsider.employeeId());
        data.supervisor(team, supervisor.employeeId());
        UUID site = assignedJobSite(worker.employeeId());
        api.sync(worker, located(WORK_START, "2026-11-24T06:58", site), event(BREAK_START, "2026-11-24T12:00"),
                event(BREAK_END, "2026-11-24T12:30"), located(WORK_STOP, "2026-11-24T16:35"),
                located(WORK_START, "2026-11-26T07:05", site));
        api.sync(outsider, located(WORK_START, "2026-11-24T07:00"), located(WORK_STOP, "2026-11-24T15:00"));
        leave(worker, "SICK", LocalDate.of(2026, 11, 25));
        leave(outsider, "ANNUAL", LocalDate.of(2026, 11, 25));
    }

    /** The shared database keeps only the seeded roles (other tests list them). */
    @AfterEach
    void removeCustomRole() {
        if (customRole != null) {
            jdbc.update("delete from role_permissions where role_id = (select id from roles where code = ?)", customRole);
            jdbc.update("delete from roles where code = ?", customRole);
            rolePermissions.reload();
        }
    }

    @Test
    void timesheetExportHasTheSummaryRowsOfTheScopeAsGermanExcelCsv() throws Exception {
        String bearer = supervisorBearer();
        MvcResult result = api.getRaw(bearer, "/api/v1/reports/timesheets.csv" + NOVEMBER)
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/csv;charset=UTF-8"))
                .andExpect(header().string("Content-Disposition",
                        startsWith("attachment; filename=\"timesheets_2026-11-01_2026-11-30.csv\"")))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn();

        byte[] bytes = result.getResponse().getContentAsByteArray();
        assertThat(bytes).startsWith((byte) 0xEF, (byte) 0xBB, (byte) 0xBF);
        List<String> lines = lines(bytes);
        assertThat(lines.getFirst()).startsWith("employeeNumber;employeeName;team;from;to;targetMinutes;workedMinutes");
        assertThat(lines).anyMatch(line -> line.startsWith(worker.employeeNumber() + ";"))
                .noneMatch(line -> line.startsWith(outsider.employeeNumber() + ";"));

        String summary = api.fetch(bearer, "/api/v1/timesheets/summary" + NOVEMBER + "&employeeId=" + worker.employeeId());
        String[] row = rowOf(lines, worker.employeeNumber());
        assertThat(Integer.parseInt(row[6])).isEqualTo(AttendanceTestClient.<Integer>read(summary, "$.items[0].workedMinutes"));
        assertThat(Integer.parseInt(row[9])).isEqualTo(AttendanceTestClient.<Integer>read(summary, "$.items[0].overtimeMinutes"));
        assertThat(audits(supervisor, "timesheets")).isEqualTo(1);
    }

    @Test
    void attendanceExportShowsCoordinatesOnlyToAttendanceReaders() throws Exception {
        List<String> bySupervisor = lines(api.getRaw(supervisorBearer(), "/api/v1/reports/attendance.csv" + NOVEMBER)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        String[] completed = rowOf(bySupervisor, worker.employeeNumber());
        assertThat(completed[3]).isEqualTo("2026-11-24");
        assertThat(completed[5]).isEqualTo("2026-11-24 06:58");
        assertThat(completed[6]).isEqualTo("2026-11-24 16:35");
        assertThat(completed[7]).isEqualTo("COMPLETE");
        assertThat(completed[8]).isEqualTo(String.valueOf(577 - 30));
        assertThat(completed[12]).isEqualTo("CAPTURED");
        assertThat(completed[13]).isEqualTo("51,36121");
        assertThat(completed[18]).isEqualTo("51,36121");
        assertThat(bySupervisor).anyMatch(line -> line.contains(";MISSING_CLOCK_OUT;"))
                .noneMatch(line -> line.startsWith(outsider.employeeNumber() + ";"));

        Account hoursOnly = data.account();
        String role = timesheetOnlyRole();
        List<String> withoutLocations = lines(api.getRaw(api.bearer(hoursOnly, role),
                        "/api/v1/reports/attendance.csv" + NOVEMBER + "&employeeId=" + worker.employeeId())
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        String[] masked = rowOf(withoutLocations, worker.employeeNumber());
        assertThat(masked[8]).isEqualTo(completed[8]);
        assertThat(Arrays.copyOfRange(masked, 12, masked.length)).containsOnly("");
        assertThat(String.join("\n", withoutLocations)).doesNotContain("51,36").doesNotContain("Georg-Schumann");

        assertThat(audits(supervisor, "attendance")).isEqualTo(1);
        assertThat(count("select count(*) from audit_events where action = 'REPORT_EXPORTED' and details::text like ?",
                "%51.36%")).isZero();
    }

    @Test
    void leaveExportFollowsTheLeaveListScope() throws Exception {
        List<String> lines = lines(api.getRaw(supervisorBearer(), "/api/v1/reports/leave.csv?status=APPROVED")
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", startsWith("attachment; filename=\"leave.csv\"")))
                .andReturn().getResponse().getContentAsByteArray());

        assertThat(lines.getFirst()).isEqualTo("requestNumber;employeeNumber;employeeName;type;status;startDate;"
                + "endDate;workingDays;unpaidDays;submittedAt;decidedAt;decidedBy;timeZone");
        assertThat(lines).anyMatch(line -> line.contains(";" + worker.employeeNumber() + ";")
                && line.contains(";SICK;APPROVED;2026-11-25;2026-11-25;1;0;"))
                .noneMatch(line -> line.contains(";" + outsider.employeeNumber() + ";"));
        assertThat(audits(supervisor, "leave")).isEqualTo(1);
    }

    @Test
    void textThatLooksLikeAFormulaIsDefused() throws Exception {
        jdbc.update("update employees set first_name = '=HYPERLINK(\"http://x\";\"y\")' where id = ?",
                worker.employeeId());

        List<String> lines = lines(api.getRaw(supervisorBearer(), "/api/v1/reports/timesheets.csv" + NOVEMBER)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());

        assertThat(lines).anyMatch(line -> line.startsWith(worker.employeeNumber()
                + ";\"'=HYPERLINK(\"\"http://x\"\";\"\"y\"\") " + worker.employeeNumber() + "\";"));
    }

    @Test
    void exportsAreRefusedBeforeAnythingIsWritten() throws Exception {
        String employee = api.employee(worker);
        for (String url : List.of("/api/v1/reports/timesheets.csv" + NOVEMBER, "/api/v1/reports/attendance.csv" + NOVEMBER,
                "/api/v1/reports/leave.csv")) {
            api.getRaw(employee, url).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            api.getRaw("", url).andExpect(status().isUnauthorized());
        }
        api.getRaw(supervisorBearer(), "/api/v1/reports/timesheets.csv?from=2026-01-01&to=2026-12-31")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LARGE"));
        api.getRaw(supervisorBearer(), "/api/v1/reports/attendance.csv" + NOVEMBER + "&employeeId=" + outsider.employeeId())
                .andExpect(status().isForbidden());
        assertThat(audits(supervisor, "attendance")).isZero();
    }

    private String supervisorBearer() {
        return api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    private int audits(Account actor, String report) {
        return count("select count(*) from audit_events where action = 'REPORT_EXPORTED' and actor_user_id = ? "
                + "and details::jsonb ->> 'report' = ?", actor.userId(), report);
    }

    private static List<String> lines(byte[] bytes) {
        String text = new String(bytes, StandardCharsets.UTF_8);
        assertThat(text).startsWith("﻿").endsWith("\r\n");
        return List.of(text.substring(1).split("\r\n"));
    }

    private static String[] rowOf(List<String> lines, String employeeNumber) {
        return lines.stream().filter(line -> line.startsWith(employeeNumber + ";")).findFirst().orElseThrow()
                .split(";", -1);
    }

    private void leave(Account employee, String type, LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + LEAVE_NUMBERS.incrementAndGet();
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, ?, ?, ?, 1, 0, 'APPROVED', ?, ?, ?)""",
                request, number, employee.employeeId(), type, day, day, now, now, supervisor.userId());
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }

    /** A custom role with timesheets.read.all only: hours, but no attendance locations. */
    private String timesheetOnlyRole() {
        String code = "TS_EXPORT_" + Long.toHexString(ThreadLocalRandom.current().nextLong() & 0xffffffffL)
                .toUpperCase(Locale.ROOT);
        jdbc.update("insert into roles (code, name) values (?, ?)", code, code);
        jdbc.update("""
                insert into role_permissions (role_id, permission_id)
                select r.id, p.id from roles r, permissions p where r.code = ? and p.code = 'timesheets.read.all'""",
                code);
        rolePermissions.reload();
        customRole = code;
        return code;
    }
}
