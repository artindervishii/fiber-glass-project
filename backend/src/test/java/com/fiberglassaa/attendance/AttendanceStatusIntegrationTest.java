package com.fiberglassaa.attendance;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.LIMIT_CONFIRMED;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.common.events.DailyLimitReached;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.event.ApplicationEvents;

/** Status snapshot, the daily limit and midnight stops, scheduled checks and the supervisor's view. */
class AttendanceStatusIntegrationTest extends AttendanceIntegrationTestBase {

    @Autowired
    ApplicationEvents applicationEvents;

    @Autowired
    AttendanceJobs jobs;

    Account worker;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T07:30");
        worker = data.account("EMPLOYEE");
        site = assignedJobSite(worker.employeeId());
    }

    @Test
    void showsTheRunningSessionAndItsFlags() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));

        clock.setBerlin("2026-11-26T13:40");
        String working = api.myStatus(worker);
        assertThat(AttendanceTestClient.<String>read(working, "$.state")).isEqualTo("WORKING");
        assertThat(AttendanceTestClient.<String>read(working, "$.session.startLocationStatus")).isEqualTo("CAPTURED");
        assertThat(AttendanceTestClient.<String>read(working, "$.session.jobSite.id")).isEqualTo(site.toString());
        assertThat(AttendanceTestClient.<Integer>read(working, "$.today.workedMinutes")).isEqualTo(400);
        assertThat(AttendanceTestClient.<Integer>read(working, "$.today.targetMinutes")).isEqualTo(480);
        assertThat(AttendanceTestClient.<Integer>read(working, "$.policy.overtimeAfterMinutes")).isEqualTo(480);
        assertThat(AttendanceTestClient.<Boolean>read(working, "$.policy.locationRequiredToStart")).isTrue();
        assertThat(AttendanceTestClient.<List<String>>read(working, "$.flags")).containsExactly("BREAK_DUE");
        assertThat(AttendanceTestClient.<String>read(working, "$.suggestedJobSite.id")).isEqualTo(site.toString());
        assertThat(AttendanceTestClient.<String>read(working, "$.serverTime")).isEqualTo(clock.instant().toString());

        api.sync(worker, event(BREAK_START, "2026-11-26T13:40"));
        String onBreak = api.myStatus(worker);
        assertThat(AttendanceTestClient.<String>read(onBreak, "$.state")).isEqualTo("ON_BREAK");
        assertThat(AttendanceTestClient.<String>read(onBreak, "$.session.currentBreakStartedAt")).isNotNull();

        clock.setBerlin("2026-11-26T14:25");
        api.sync(worker, event(BREAK_END, "2026-11-26T14:25"));
        clock.setBerlin("2026-11-26T17:20");
        String nearLimit = api.myStatus(worker);
        assertThat(AttendanceTestClient.<Integer>read(nearLimit, "$.today.workedMinutes")).isEqualTo(575);
        assertThat(AttendanceTestClient.<Integer>read(nearLimit, "$.today.breakMinutes")).isEqualTo(45);
        assertThat(AttendanceTestClient.<List<String>>read(nearLimit, "$.flags"))
                .containsExactly("OVERTIME", "NEAR_LIMIT");

        clock.setBerlin("2026-11-26T17:46");
        assertThat(AttendanceTestClient.<List<String>>read(api.myStatus(worker), "$.flags"))
                .containsExactly("OVERTIME", "LIMIT_CHECK");
        String confirmed = api.sync(worker, event(LIMIT_CONFIRMED, "2026-11-26T17:46"));
        assertThat(AttendanceTestClient.<List<String>>read(confirmed, "$.status.flags")).containsExactly("OVERTIME");
    }

    @Test
    void todayAndWeekIncludeTheOpenSessionAndOpenBreakUpToServerTime() throws Exception {
        clock.setBerlin("2026-11-26T12:30");
        String synced = api.sync(worker, located(WORK_START, "2026-11-26T07:00", site),
                event(BREAK_START, "2026-11-26T12:00"));
        assertThat(AttendanceTestClient.<String>read(synced, "$.status.state")).isEqualTo("ON_BREAK");
        assertThat(AttendanceTestClient.<Integer>read(synced, "$.status.today.workedMinutes")).isEqualTo(300);
        assertThat(AttendanceTestClient.<Integer>read(synced, "$.status.today.breakMinutes")).isEqualTo(30);
        assertThat(AttendanceTestClient.<Integer>read(synced, "$.status.week.workedMinutes")).isEqualTo(300);
        assertThat(AttendanceTestClient.<Integer>read(synced, "$.status.week.days[3].workedMinutes")).isEqualTo(300);

        clock.setBerlin("2026-11-26T12:45");
        String onBreak = api.myStatus(worker);
        assertThat(AttendanceTestClient.<Integer>read(onBreak, "$.today.workedMinutes")).isEqualTo(300);
        assertThat(AttendanceTestClient.<Integer>read(onBreak, "$.today.breakMinutes")).isEqualTo(45);
        assertThat(AttendanceTestClient.<String>read(onBreak, "$.session.currentBreakStartedAt"))
                .isEqualTo(MutableClock.berlin("2026-11-26T12:00").toString());

        api.sync(worker, event(BREAK_END, "2026-11-26T12:45"));
        clock.setBerlin("2026-11-26T13:15");
        String working = api.myStatus(worker);
        assertThat(AttendanceTestClient.<Integer>read(working, "$.today.workedMinutes")).isEqualTo(330);
        assertThat(AttendanceTestClient.<Integer>read(working, "$.today.breakMinutes")).isEqualTo(45);
        assertThat(AttendanceTestClient.<Integer>read(working, "$.week.workedMinutes")).isEqualTo(330);
    }

    @Test
    void endsAnUnconfirmedSessionAtMidnightAndReportsTheMissedClockOut() throws Exception {
        clock.setBerlin("2026-11-26T13:00");
        api.sync(worker, located(WORK_START, "2026-11-26T07:05", site), event(BREAK_START, "2026-11-26T12:10"),
                event(BREAK_END, "2026-11-26T12:55"));

        clock.setBerlin("2026-11-27T07:30");
        String morning = api.myStatus(worker);
        assertThat(AttendanceTestClient.<String>read(morning, "$.state")).isEqualTo("NOT_WORKING");
        assertThat(AttendanceTestClient.<String>read(morning, "$.today.date")).isEqualTo("2026-11-27");
        assertThat(AttendanceTestClient.<String>read(morning, "$.openIssues[0].type")).isEqualTo("MISSING_CLOCK_OUT");
        assertThat(AttendanceTestClient.<String>read(morning, "$.openIssues[0].date")).isEqualTo("2026-11-26");
        assertThat(AttendanceTestClient.<String>read(morning, "$.openIssues[0].startedAt"))
                .isEqualTo(MutableClock.berlin("2026-11-26T07:05").toString());
        Map<String, Object> systemStop = jdbc.queryForMap("""
                select status, type, occurred_at from attendance_events
                where employee_id = ? and source = 'SYSTEM'""", worker.employeeId());
        assertThat(systemStop.get("status")).isEqualTo("NEEDS_REVIEW");
        assertThat(systemStop.get("type")).isEqualTo("WORK_STOP");

        String day = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isZero();
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses"))
                .containsExactly("MISSING_CLOCK_OUT", "INCOMPLETE");
        assertThat(AttendanceTestClient.<Map<String, Object>>read(day, "$.sessions[0]")).doesNotContainKey("endedAt");

        jobs.announceMissedClockOuts();
        jobs.announceMissedClockOuts();
        assertThat(applicationEvents.stream(MissedClockOutDetected.class)
                .filter(e -> e.employeeId().equals(worker.employeeId())))
                .singleElement()
                .satisfies(e -> assertThat(e.date()).isEqualTo(LocalDate.of(2026, 11, 26)));

        // The phone was offline: the real stop of yesterday arrives now and replaces the system stop.
        String late = api.sync(worker, located(WORK_STOP, "2026-11-26T16:20"));
        assertThat(AttendanceTestClient.<String>read(late, "$.results[0].status")).isEqualTo("ACCEPTED");
        assertThat(AttendanceTestClient.<List<Object>>read(late, "$.status.openIssues")).isEmpty();
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes")).isEqualTo(510);
        assertThat(count("select count(*) from attendance_events where employee_id = ? and source = 'SYSTEM' "
                + "and status = 'VOIDED'", worker.employeeId())).isEqualTo(1);
    }

    /** QA1 B2: a break still running when the system stopped the session must not count until that stop. */
    @Test
    void aBreakStillRunningAtTheSystemStopCountsNothing() throws Exception {
        clock.setBerlin("2026-11-27T13:00");
        // 06:05Z and 11:10Z, as in the QA repro; no stop and no break end.
        api.sync(worker, located(WORK_START, "2026-11-27T07:05", site), event(BREAK_START, "2026-11-27T12:10"));

        clock.setBerlin("2026-11-29T08:00");
        String day = api.day(worker, "2026-11-27");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(day, "$.breakMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(day, "$.sessions[0].breakMinutes")).isZero();
        assertThat(AttendanceTestClient.<Map<String, Object>>read(day, "$.sessions[0].breaks[0]"))
                .doesNotContainKey("endedAt");
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses")).contains("MISSING_CLOCK_OUT");
        String week = api.fetch(api.employee(worker), "/api/v1/me/timesheets/week?date=2026-11-27");
        assertThat(AttendanceTestClient.<Integer>read(week, "$.breakMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(week, "$.days[4].breakMinutes")).isZero();
    }

    @Test
    void theScheduledChecksStopSessionsAndAnnounceTheLimitOnce() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));

        clock.setBerlin("2026-11-26T16:00");
        jobs.announceDailyLimits();
        assertThat(applicationEvents.stream(DailyLimitReached.class)
                .filter(e -> e.employeeId().equals(worker.employeeId()))).isEmpty();

        clock.setBerlin("2026-11-26T17:05");
        jobs.announceDailyLimits();
        jobs.announceDailyLimits();
        assertThat(applicationEvents.stream(DailyLimitReached.class)
                .filter(e -> e.employeeId().equals(worker.employeeId()))).hasSize(1);

        clock.setBerlin("2026-11-27T00:10");
        jobs.applyAutoStops();
        assertThat(jdbc.queryForObject("select end_kind from work_sessions where employee_id = ?", String.class,
                worker.employeeId())).isEqualTo("AUTO_STOPPED");
        jobs.applyAutoStops();
        assertThat(count("select count(*) from attendance_events where employee_id = ? and source = 'SYSTEM'",
                worker.employeeId())).isEqualTo(1);
    }

    @Test
    void aLateStillWorkingAnswerReopensTheSession() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));
        clock.setBerlin("2026-11-27T00:30");
        assertThat(AttendanceTestClient.<String>read(api.myStatus(worker), "$.state")).isEqualTo("NOT_WORKING");

        String body = api.sync(worker, event(LIMIT_CONFIRMED, "2026-11-26T23:00"));

        assertThat(AttendanceTestClient.<String>read(body, "$.results[0].status")).isEqualTo("ACCEPTED");
        assertThat(AttendanceTestClient.<String>read(body, "$.status.state")).isEqualTo("WORKING");
        assertThat(AttendanceTestClient.<String>read(body, "$.status.today.date")).isEqualTo("2026-11-26");
        assertThat(AttendanceTestClient.<List<Object>>read(body, "$.status.openIssues")).isEmpty();
    }

    @Test
    void supervisorsSeeTheirTeamOnly() throws Exception {
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        Account outsider = data.account("EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));
        // Not assigned to that site: flagged for review.
        api.sync(outsider, located(WORK_START, "2026-11-26T07:10", site));

        String bearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        String teamStatus = api.fetch(bearer, "/api/v1/attendance/status");
        assertThat(AttendanceTestClient.<List<String>>read(teamStatus, "$.items[*].employee.id"))
                .contains(worker.employeeId().toString(), supervisor.employeeId().toString())
                .doesNotContain(outsider.employeeId().toString());
        assertThat(AttendanceTestClient.<List<String>>read(teamStatus,
                "$.items[?(@.employee.id == '" + worker.employeeId() + "')].state")).containsExactly("WORKING");

        String events = api.fetch(bearer, "/api/v1/attendance/events?status=NEEDS_REVIEW");
        assertThat(AttendanceTestClient.<List<String>>read(events, "$.items[*].employee.id"))
                .doesNotContain(outsider.employeeId().toString());
        api.getRaw(bearer, "/api/v1/attendance/events?employeeId={id}", outsider.employeeId())
                .andExpect(status().isForbidden());

        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        String outsiderEvents = api.fetch(hr, "/api/v1/attendance/events?employeeId={id}&status=NEEDS_REVIEW",
                outsider.employeeId());
        assertThat(AttendanceTestClient.<Integer>read(outsiderEvents, "$.totalItems")).isEqualTo(1);
        assertThat(AttendanceTestClient.<String>read(outsiderEvents, "$.items[0].location.status")).isEqualTo("CAPTURED");
        String teamOnly = api.fetch(hr, "/api/v1/attendance/status?teamId={team}", team);
        assertThat(AttendanceTestClient.<List<String>>read(teamOnly, "$.items[*].employee.id"))
                .containsExactly(worker.employeeId().toString());

        String own = api.fetch(api.employee(worker), "/api/v1/attendance/status");
        assertThat(AttendanceTestClient.<List<String>>read(own, "$.items[*].employee.id"))
                .containsExactly(worker.employeeId().toString());
    }

    @Test
    void aSupervisorResolvesFlaggedEventsOfTheTeam() throws Exception {
        Account supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        clock.setBerlin("2026-11-26T17:00");
        Map<String, Object> noFix = event(WORK_START, "2026-11-26T07:00");
        noFix.put("location", Map.of("status", "UNAVAILABLE"));
        String synced = api.sync(worker, noFix, located(WORK_STOP, "2026-11-26T15:00"));
        UUID flagged = UUID.fromString(read(synced, "$.results[0].eventId"));
        String bearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        api.postRaw(bearer, "/api/v1/attendance/events/{id}/resolve",
                        Map.of("decision", "ACCEPT", "correctedOccurredAt",
                                MutableClock.berlin("2026-11-26T06:45").toString(), "note", "Site log"), flagged)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.resolution.decision").value("ACCEPT"))
                .andExpect(jsonPath("$.resolution.resolvedByName").isNotEmpty())
                .andExpect(jsonPath("$.occurredAt").value(MutableClock.berlin("2026-11-26T07:00").toString()));

        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes"))
                .isEqualTo(495);
        assertThat(count("select count(*) from audit_events where entity_id = ? and action = 'ATTENDANCE_EVENT_RESOLVED'",
                flagged)).isEqualTo(1);
        api.postRaw(bearer, "/api/v1/attendance/events/{id}/resolve", Map.of("decision", "REJECT"), flagged)
                .andExpect(status().isConflict());

        // Nobody resolves their own events.
        Map<String, Object> ownNoFix = event(WORK_START, "2026-11-26T07:00");
        String own = api.sync(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), List.of(ownNoFix));
        api.postRaw(bearer, "/api/v1/attendance/events/{id}/resolve", Map.of("decision", "ACCEPT"),
                UUID.fromString(read(own, "$.results[0].eventId"))).andExpect(status().isForbidden());
    }

    @Test
    void aSystemStopCanOnlyBeAccepted() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site));
        clock.setBerlin("2026-11-27T07:00");
        api.myStatus(worker);
        UUID systemStop = jdbc.queryForObject(
                "select id from attendance_events where employee_id = ? and source = 'SYSTEM'", UUID.class,
                worker.employeeId());
        String hr = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");

        api.postRaw(hr, "/api/v1/attendance/events/{id}/resolve", Map.of("decision", "REJECT"), systemStop)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("decision"));
        api.postRaw(hr, "/api/v1/attendance/events/{id}/resolve", Map.of("decision", "ACCEPT",
                        "correctedOccurredAt", MutableClock.berlin("2026-11-26T16:00").toString()), systemStop)
                .andExpect(status().isOk());

        String day = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(540);
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses")).isEmpty();
    }
}
