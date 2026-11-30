package com.fiberglassaa.timesheet;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import com.fiberglassaa.attendance.MutableClock;
import com.fiberglassaa.identity.RolePermissionService;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Week, month and day views over real recorded data, and who may see whose hours and locations. */
class TimesheetIntegrationTest extends AttendanceIntegrationTestBase {

    @Autowired
    RolePermissionService rolePermissions;

    Account worker;
    Account supervisor;
    Account outsider;
    UUID team;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
    }

    /** The drawn week KW 48: 8:27, 8:52, annual leave, a missing clock-out and today in progress. */
    @Test
    void computesTheWeekWithLeaveMissingClockOutAndToday() throws Exception {
        recordDrawnWeek();
        approvedAnnualLeave(worker.employeeId(), LocalDate.of(2026, 11, 25));

        String week = api.fetch(api.employee(worker), "/api/v1/me/timesheets/week?date=2026-11-27");

        assertThat(AttendanceTestClient.<Integer>read(week, "$.isoWeek")).isEqualTo(48);
        assertThat(AttendanceTestClient.<String>read(week, "$.startDate")).isEqualTo("2026-11-23");
        assertThat(AttendanceTestClient.<Integer>read(week, "$.targetMinutes")).isEqualTo(2400);
        assertThat(AttendanceTestClient.<Integer>read(week, "$.workedMinutes")).isEqualTo(507 + 532 + 242);
        assertThat(AttendanceTestClient.<Integer>read(week, "$.creditedMinutes")).isEqualTo(480);
        // As drawn ("25:19 of 40:00", overtime 0:00): overtime counts per week by default.
        assertThat(AttendanceTestClient.<Integer>read(week, "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-24"), "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(week, "$.remainingMinutes")).isEqualTo(2400 - 1281 - 480);
        assertThat(AttendanceTestClient.<Integer>read(week, "$.workingDays")).isEqualTo(5);
        assertThat(AttendanceTestClient.<Integer>read(week, "$.workedDays")).isEqualTo(3);
        assertThat(AttendanceTestClient.<List<String>>read(week, "$.days[*].kind"))
                .containsExactly("RECORDED", "RECORDED", "LEAVE", "OPEN", "TODAY", "OFF", "OFF");
        assertThat(AttendanceTestClient.<String>read(week, "$.days[2].leave.type")).isEqualTo("ANNUAL");
        assertThat(AttendanceTestClient.<List<String>>read(week, "$.days[3].statuses"))
                .containsExactly("MISSING_CLOCK_OUT", "INCOMPLETE");
        assertThat(AttendanceTestClient.<Map<String, Object>>read(week, "$.days[3]")).doesNotContainKey("lastEndAt");
        assertThat(AttendanceTestClient.<Boolean>read(week, "$.days[4].inProgress")).isTrue();
        assertThat(AttendanceTestClient.<String>read(week, "$.days[5].dayType")).isEqualTo("WEEKEND");

        String status = api.myStatus(worker);
        assertThat(AttendanceTestClient.<Integer>read(status, "$.week.workedMinutes")).isEqualTo(1281);
        assertThat(AttendanceTestClient.<Integer>read(status, "$.week.creditedMinutes")).isEqualTo(480);
        assertThat(AttendanceTestClient.<List<String>>read(status, "$.week.days[*].kind"))
                .containsExactly("RECORDED", "RECORDED", "LEAVE", "OPEN", "TODAY", "OFF", "OFF");
        assertThat(AttendanceTestClient.<Integer>read(status, "$.today.workedMinutes")).isEqualTo(242);
    }

    @Test
    void computesTheMonthWithItsHolidayAndWeeks() throws Exception {
        recordDrawnWeek();

        String month = api.fetch(api.employee(worker), "/api/v1/me/timesheets/month?month=2026-11");

        assertThat(AttendanceTestClient.<Integer>read(month, "$.workingDays")).isEqualTo(20);
        assertThat(AttendanceTestClient.<Integer>read(month, "$.targetMinutes")).isEqualTo(20 * 480);
        assertThat(AttendanceTestClient.<Integer>read(month, "$.days.length()")).isEqualTo(30);
        assertThat(AttendanceTestClient.<String>read(month, "$.days[17].dayType")).isEqualTo("HOLIDAY");
        assertThat(AttendanceTestClient.<String>read(month, "$.days[17].holidayName")).isEqualTo("Buß- und Bettag");
        assertThat(AttendanceTestClient.<List<Integer>>read(month, "$.weeks[*].isoWeek"))
                .containsExactly(44, 45, 46, 47, 48, 49);
        assertThat(AttendanceTestClient.<Integer>read(month, "$.weeks[4].workedMinutes")).isEqualTo(1281);
        assertThat(AttendanceTestClient.<Integer>read(month, "$.weeks[0].targetMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(month, "$.workedDays")).isEqualTo(2);

        api.getRaw(api.employee(worker), "/api/v1/me/timesheets/month?month=2026-13")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void locationsOnlyForReadersOfTheEmployeesAttendance() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-24T06:58", site), located(WORK_STOP, "2026-11-24T16:35"));
        String url = "/api/v1/employees/{id}/timesheets/days/2026-11-24";

        String bySupervisor = api.fetch(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), url, worker.employeeId());
        assertThat(AttendanceTestClient.<Double>read(bySupervisor, "$.sessions[0].startLocation.latitude"))
                .isEqualTo(51.36121);
        assertThat(count("select count(*) from audit_events where action = 'TIMESHEET_DAY_VIEWED' "
                + "and subject_employee_id = ?", worker.employeeId())).isEqualTo(1);

        String readerRole = timesheetOnlyRole();
        Account reader = data.account(readerRole);
        String byReader = api.fetch(api.bearer(reader, readerRole), url, worker.employeeId());
        assertThat(AttendanceTestClient.<Integer>read(byReader, "$.workedMinutes")).isEqualTo(577);
        assertThat(AttendanceTestClient.<Map<String, Object>>read(byReader, "$.sessions[0]"))
                .doesNotContainKeys("startLocation", "stopLocation");

        String byOwner = api.fetch(api.employee(worker), url, worker.employeeId());
        assertThat(AttendanceTestClient.<String>read(byOwner, "$.sessions[0].stopLocation.status")).isEqualTo("CAPTURED");
    }

    @Test
    void nobodyReadsHoursOutsideTheirScope() throws Exception {
        api.getRaw(api.employee(outsider), "/api/v1/employees/{id}/timesheets/week?date=2026-11-27",
                worker.employeeId()).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        api.getRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"),
                "/api/v1/employees/{id}/timesheets/month?month=2026-11", outsider.employeeId())
                .andExpect(status().isForbidden());
        api.getRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"),
                "/api/v1/employees/{id}/timesheets/week?date=2026-11-27", worker.employeeId())
                .andExpect(status().isOk());
        api.getRaw(api.bearer(data.account("PAYROLL"), "PAYROLL"),
                "/api/v1/employees/{id}/timesheets/days/2026-11-26", outsider.employeeId())
                .andExpect(status().isOk());
        api.getRaw("", "/api/v1/me/timesheets/week?date=2026-11-27").andExpect(status().isUnauthorized());
    }

    @Test
    void weeklyOvertimeOfAWeekAcrossMonthsAddsUpInEveryView() throws Exception {
        // Mon 30 Nov .. Fri 4 Dec, 9 h a day: 45 h against 40 h; the week passes its target on Friday.
        clock.setBerlin("2026-12-05T10:00");
        List<Map<String, Object>> events = new java.util.ArrayList<>();
        for (String day : List.of("2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04")) {
            events.add(located(WORK_START, day + "T07:00", site));
            events.add(located(WORK_STOP, day + "T16:00"));
        }
        api.sync(api.employee(worker), events);
        String bearer = api.employee(worker);

        String week = api.fetch(bearer, "/api/v1/me/timesheets/week?date=2026-12-02");
        String november = api.fetch(bearer, "/api/v1/me/timesheets/month?month=2026-11");
        String december = api.fetch(bearer, "/api/v1/me/timesheets/month?month=2026-12");

        assertThat(AttendanceTestClient.<Integer>read(week, "$.overtimeMinutes")).isEqualTo(300);
        assertThat(AttendanceTestClient.<Integer>read(november, "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(december, "$.overtimeMinutes")).isEqualTo(300);
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-30"), "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-12-03"), "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-12-04"), "$.overtimeMinutes")).isEqualTo(300);
        // The live status chip still follows the day's target.
        clock.setBerlin("2026-12-07T16:30");
        api.sync(worker, located(WORK_START, "2026-12-07T07:00", site));
        assertThat(AttendanceTestClient.<List<String>>read(api.myStatus(worker), "$.flags")).contains("OVERTIME");
    }

    @Test
    void suggestsTheEndTimeTheCrewClockedOutAt() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        for (String stop : List.of("2026-11-26T16:20", "2026-11-26T16:20", "2026-11-26T15:50")) {
            Account mate = data.account("EMPLOYEE");
            data.member(team, mate.employeeId());
            api.sync(mate, located(WORK_START, "2026-11-26T07:00", site), located(WORK_STOP, stop));
        }
        api.sync(worker, located(WORK_START, "2026-11-26T07:05", site));

        clock.setBerlin("2026-11-27T07:30");
        String day = api.day(worker, "2026-11-26");

        assertThat(AttendanceTestClient.<String>read(day, "$.suggestedEndAt"))
                .isEqualTo(MutableClock.berlin("2026-11-26T16:20").toString());
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.sessions[0].flags")).contains("MISSING_CLOCK_OUT");
    }

    /** Mon 8:27, Tue 8:52, Wed nothing recorded, Thu no clock-out, Fri working since 07:12. */
    private void recordDrawnWeek() throws Exception {
        api.sync(worker,
                located(WORK_START, "2026-11-23T07:02", site), event(BREAK_START, "2026-11-23T12:00"),
                event(BREAK_END, "2026-11-23T12:45"), located(WORK_STOP, "2026-11-23T16:14"),
                located(WORK_START, "2026-11-24T06:58", site), event(BREAK_START, "2026-11-24T09:30"),
                event(BREAK_END, "2026-11-24T09:45"), event(BREAK_START, "2026-11-24T12:15"),
                event(BREAK_END, "2026-11-24T12:45"), located(WORK_STOP, "2026-11-24T16:35"),
                located(WORK_START, "2026-11-26T07:05", site), event(BREAK_START, "2026-11-26T12:10"),
                event(BREAK_END, "2026-11-26T12:55"),
                located(WORK_START, "2026-11-27T07:12", site), event(BREAK_START, "2026-11-27T09:30"),
                event(BREAK_END, "2026-11-27T10:00"));
    }

    /** An approved one-day annual leave request, stored like the leave module stores it. */
    private void approvedAnnualLeave(UUID employeeId, LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        Timestamp decided = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, 'ANNUAL', ?, ?, 1, 0, 'APPROVED', ?, ?, ?)""",
                request, number, employeeId, day, day, decided, decided, supervisor.userId());
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }

    /** A custom role with timesheets.read.all only: hours, but no attendance locations. */
    private String timesheetOnlyRole() {
        String code = "TS_READER_" + Long.toHexString(ThreadLocalRandom.current().nextLong() & 0xffffffffL)
                .toUpperCase(Locale.ROOT);
        jdbc.update("insert into roles (code, name) values (?, ?)", code, code);
        jdbc.update("""
                insert into role_permissions (role_id, permission_id)
                select r.id, p.id from roles r, permissions p where r.code = ? and p.code = 'timesheets.read.all'""",
                code);
        rolePermissions.reload();
        return code;
    }
}
