package com.fiberglassaa.dashboard;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.MutableClock;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * GET /dashboard/overview on Thursday 26 Nov 2026, 09:00 in Berlin. Crew: working, on break, not started, on
 * leave today, on leave next Monday, a session from yesterday that is due for its system stop, and an outsider
 * who is working. Waiting for review: a start without location fix each for the crew, the supervisor and the
 * outsider, plus the crew's midnight system stop. Pending: one time correction each.
 */
class DashboardOverviewTest extends AttendanceIntegrationTestBase {

    private static final String OVERVIEW = "/api/v1/dashboard/overview";

    Account supervisor;
    Account working;
    Account onBreak;
    Account notStarted;
    Account onLeaveToday;
    Account onLeaveMonday;
    Account forgotToStop;
    Account outsider;
    UUID team;
    UUID otherTeam;
    UUID tinySchedule;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-25T08:00");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        working = data.account("EMPLOYEE");
        onBreak = data.account("EMPLOYEE");
        notStarted = data.account("EMPLOYEE");
        onLeaveToday = data.account("EMPLOYEE");
        onLeaveMonday = data.account("EMPLOYEE");
        forgotToStop = data.account("EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        otherTeam = data.team(TestData.unique("Crew"), true);
        data.supervisor(team, supervisor.employeeId());
        for (Account member : new Account[] {working, onBreak, notStarted, onLeaveToday, onLeaveMonday, forgotToStop}) {
            data.member(team, member.employeeId());
        }
        data.member(otherTeam, outsider.employeeId());

        // One hour a week of target: Monday's two hours and this morning's two hours are 3 h overtime.
        tinySchedule = data.schedule(TestData.unique("Monday hour"), 60);
        jdbc.update("update employees set work_schedule_id = ? where id = ?", tinySchedule, working.employeeId());
        // Same schedule: if the forgotten session were read as still running, it would add a day of overtime.
        jdbc.update("update employees set work_schedule_id = ? where id = ?", tinySchedule, forgotToStop.employeeId());
        // Synced while running; due for its system stop at midnight, which nothing applies before the overview.
        api.sync(forgotToStop, located(WORK_START, "2026-11-25T07:00"));
        clock.setBerlin("2026-11-26T09:00");
        api.sync(working, located(WORK_START, "2026-11-23T07:00"), located(WORK_STOP, "2026-11-23T09:00"),
                located(WORK_START, "2026-11-26T07:00"));
        api.sync(onBreak, located(WORK_START, "2026-11-26T07:00"), event(BREAK_START, "2026-11-26T08:50"));
        api.sync(outsider, located(WORK_START, "2026-11-26T06:30"));

        // A start without a location fix waits for review (locationRequiredToStart is on by default).
        for (Account account : new Account[] {onLeaveMonday, supervisor, outsider}) {
            api.sync(account, startWithoutLocation("2026-11-24T08:00"), located(WORK_STOP, "2026-11-24T12:00"));
        }
        correction(notStarted, "2026-11-24");
        correction(supervisor, "2026-11-23");
        correction(outsider, "2026-11-23");

        leave(onLeaveToday, "APPROVED", LocalDate.of(2026, 11, 26));
        leave(onLeaveMonday, "APPROVED", LocalDate.of(2026, 11, 30));
        leave(working, "PENDING", LocalDate.of(2026, 12, 10));
        leave(supervisor, "PENDING", LocalDate.of(2026, 12, 11));
        leave(outsider, "PENDING", LocalDate.of(2026, 12, 14));
    }

    /** The shared database keeps only the seeded schedule (other tests sum the schedules' minutes). */
    @AfterEach
    void removeSchedule() {
        jdbc.update("update employees set work_schedule_id = ? where work_schedule_id = ?", TestData.DEFAULT_SCHEDULE,
                tinySchedule);
        jdbc.update("delete from work_schedule_days where work_schedule_id = ?", tinySchedule);
        jdbc.update("delete from work_schedules where id = ?", tinySchedule);
    }

    @Test
    void aSupervisorCountsTheirTeamsOnlyAndNeverTheirOwnRequests() throws Exception {
        api.getRaw(supervisorBearer(), OVERVIEW)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.attendance.onBreak").value(1))
                // notStarted, onLeaveMonday and the supervisor themself (team scope includes self); forgotToStop
                // has no target on Thursdays.
                .andExpect(jsonPath("$.attendance.notStartedToday").value(3))
                .andExpect(jsonPath("$.missingClockOuts").value(1))
                // The start without a fix and the system stop; the supervisor's own event is not theirs to review.
                .andExpect(jsonPath("$.attendanceReviews").value(2))
                .andExpect(jsonPath("$.pendingCorrections").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1))
                .andExpect(jsonPath("$.leave.onLeaveToday").value(1))
                .andExpect(jsonPath("$.leave.onLeaveNext7Days").value(1))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180))
                .andExpect(jsonPath("$.generatedAt").value("2026-11-26T08:00:00Z"));
    }

    @Test
    void decidedReviewsAndCorrectionsNoLongerCount() throws Exception {
        String bearer = supervisorBearer();
        UUID review = jdbc.queryForObject("select id from attendance_events where employee_id = ? and status = ?",
                UUID.class, onLeaveMonday.employeeId(), "NEEDS_REVIEW");
        UUID correction = jdbc.queryForObject("select id from time_corrections where employee_id = ?", UUID.class,
                notStarted.employeeId());

        api.postRaw(bearer, "/api/v1/attendance/events/{id}/resolve", Map.of("decision", "ACCEPT"), review)
                .andExpect(status().isOk());
        api.postRaw(bearer, "/api/v1/time-corrections/{id}/reject", Map.of(), correction).andExpect(status().isOk());

        api.getRaw(bearer, OVERVIEW)
                .andExpect(status().isOk())
                // Only the system stop is left: it waits for the missing clock-out to be fixed.
                .andExpect(jsonPath("$.attendanceReviews").value(1))
                .andExpect(jsonPath("$.pendingCorrections").value(0));
    }

    @Test
    void aTeamFilterNarrowsAndNeverWidens() throws Exception {
        api.getRaw(supervisorBearer(), OVERVIEW + "?teamId=" + otherTeam)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(0))
                .andExpect(jsonPath("$.attendance.notStartedToday").value(0))
                .andExpect(jsonPath("$.attendanceReviews").value(0))
                .andExpect(jsonPath("$.pendingCorrections").value(0))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(0))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(0));

        String hr = api.bearer(data.account("HR_MANAGER", "EMPLOYEE"), "HR_MANAGER", "EMPLOYEE");
        api.getRaw(hr, OVERVIEW + "?teamId=" + team)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.attendance.notStartedToday").value(2))
                .andExpect(jsonPath("$.missingClockOuts").value(1))
                .andExpect(jsonPath("$.attendanceReviews").value(2))
                .andExpect(jsonPath("$.pendingCorrections").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1))
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180));
        api.getRaw(hr, OVERVIEW + "?teamId=" + otherTeam)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.attendanceReviews").value(1))
                .andExpect(jsonPath("$.pendingCorrections").value(1))
                .andExpect(jsonPath("$.pendingLeaveRequests").value(1));
    }

    @Test
    void partsWithoutTheirPermissionAreAbsent() throws Exception {
        api.getRaw(api.bearer(data.account("PAYROLL"), "PAYROLL"), OVERVIEW + "?teamId=" + team)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attendance.workingNow").value(1))
                .andExpect(jsonPath("$.leave.onLeaveToday").value(1))
                .andExpect(jsonPath("$.attendanceReviews").doesNotExist())
                .andExpect(jsonPath("$.pendingCorrections").doesNotExist())
                .andExpect(jsonPath("$.pendingLeaveRequests").doesNotExist())
                .andExpect(jsonPath("$.overtimeMinutesThisWeek").value(180));
    }

    @Test
    void employeesWithoutManagementPermissionsAndAnonymousCallersAreRefused() throws Exception {
        api.getRaw(api.employee(working), OVERVIEW)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        api.getRaw("", OVERVIEW).andExpect(status().isUnauthorized());
    }

    private String supervisorBearer() {
        return api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    private static Map<String, Object> startWithoutLocation(String berlinTime) {
        Map<String, Object> start = event(WORK_START, berlinTime);
        start.put("location", Map.of("status", "UNAVAILABLE"));
        return start;
    }

    /** A pending request to add a forgotten 08:00–12:00 session on a day without one. */
    private void correction(Account employee, String date) throws Exception {
        Map<String, Object> body = Map.of("date", date, "type", "MISSING_START", "reasonCode", "FORGOT_TO_START",
                "requested", Map.of("startAt", MutableClock.berlin(date + "T08:00").toString(),
                        "endAt", MutableClock.berlin(date + "T12:00").toString()));
        api.postRaw(api.employee(employee), "/api/v1/me/time-corrections", body).andExpect(status().isCreated());
    }

    private void leave(Account employee, String status, LocalDate day) {
        UUID request = UUID.randomUUID();
        String number = "L-2026-" + (100000 + ThreadLocalRandom.current().nextInt(900000));
        Timestamp now = Timestamp.from(clock.instant());
        boolean approved = "APPROVED".equals(status);
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    unpaid_days, status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, 'ANNUAL', ?, ?, 1, 0, ?, ?, ?, ?)""",
                request, number, employee.employeeId(), day, day, status, now, approved ? now : null,
                approved ? supervisor.userId() : null);
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)",
                request, day);
    }
}
