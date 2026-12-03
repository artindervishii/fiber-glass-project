package com.fiberglassaa.attendance;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.VOID;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.common.events.AttendanceSyncProblem;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.web.servlet.MvcResult;

/** The offline sync contract against PostgreSQL: idempotency, ordering, concurrency and constraints. */
class AttendanceSyncIntegrationTest extends AttendanceIntegrationTestBase {

    @Autowired
    ApplicationEvents applicationEvents;

    Account worker;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T17:00");
        worker = data.account("EMPLOYEE");
        site = assignedJobSite(worker.employeeId());
    }

    @Test
    void recordsAWorkingDayWithBreaksAndComputesItsHours() throws Exception {
        String body = api.sync(worker,
                located(WORK_START, "2026-11-26T06:58", site),
                event(BREAK_START, "2026-11-26T09:30"),
                event(BREAK_END, "2026-11-26T09:45"),
                event(BREAK_START, "2026-11-26T12:15"),
                event(BREAK_END, "2026-11-26T12:45"),
                located(WORK_STOP, "2026-11-26T16:35"));

        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].status"))
                .containsOnly("ACCEPTED").hasSize(6);
        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].eventId")).doesNotContainNull();
        assertThat(AttendanceTestClient.<String>read(body, "$.status.state")).isEqualTo("NOT_WORKING");
        assertThat(AttendanceTestClient.<Integer>read(body, "$.status.today.workedMinutes")).isEqualTo(532);
        assertThat(AttendanceTestClient.<Integer>read(body, "$.status.lastCompletedSession.breakMinutes")).isEqualTo(45);
        assertThat(AttendanceTestClient.<String>read(body, "$.status.lastCompletedSession.jobSite.id"))
                .isEqualTo(site.toString());

        String day = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(532);
        // Weekly overtime (the default): 8:52 on one day stays within the 40 h of the week.
        assertThat(AttendanceTestClient.<Integer>read(day, "$.overtimeMinutes")).isZero();
        assertThat(AttendanceTestClient.<Integer>read(day, "$.sessions[0].breaks.length()")).isEqualTo(2);
        assertThat(AttendanceTestClient.<Double>read(day, "$.sessions[0].startLocation.latitude")).isEqualTo(51.36121);
        assertThat(AttendanceTestClient.<String>read(day, "$.sessions[0].stopLocation.status")).isEqualTo("CAPTURED");
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses")).isEmpty();
        assertThat(applicationEvents.stream(AttendanceSyncProblem.class)).isEmpty();
    }

    @Test
    void replaysReturnTheStoredResultWithoutDuplicates() throws Exception {
        List<Map<String, Object>> batch = List.of(located(WORK_START, "2026-11-26T07:00", site),
                located(WORK_STOP, "2026-11-26T15:00"), event(BREAK_END, "2026-11-26T15:30"));
        String bearer = api.employee(worker);

        String first = api.sync(bearer, batch);
        String replay = api.sync(bearer, batch);

        assertThat(AttendanceTestClient.<List<String>>read(first, "$.results[*].status"))
                .containsExactly("ACCEPTED", "ACCEPTED", "REJECTED");
        assertThat(AttendanceTestClient.<List<String>>read(replay, "$.results[*].status"))
                .containsExactly("DUPLICATE", "DUPLICATE", "REJECTED");
        assertThat(AttendanceTestClient.<String>read(replay, "$.results[2].code"))
                .isEqualTo("ATTENDANCE_INVALID_TRANSITION");
        assertThat(AttendanceTestClient.<List<String>>read(replay, "$.results[*].eventId"))
                .isEqualTo(read(first, "$.results[*].eventId"));
        assertThat(count("select count(*) from attendance_events where employee_id = ?", worker.employeeId()))
                .isEqualTo(3);
        assertThat(count("select count(*) from work_sessions where employee_id = ?", worker.employeeId())).isEqualTo(1);
        // The rejected event was announced once, on first receipt.
        assertThat(applicationEvents.stream(AttendanceSyncProblem.class)).singleElement()
                .satisfies(problem -> assertThat(problem.eventIds()).hasSize(1));
    }

    @Test
    void aDuplicateInsideOneBatchIsAnsweredAsDuplicate() throws Exception {
        Map<String, Object> start = located(WORK_START, "2026-11-26T07:00", site);
        String body = api.sync(api.employee(worker), List.of(start, start));

        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].status"))
                .containsExactly("ACCEPTED", "DUPLICATE");
        assertThat(count("select count(*) from attendance_events where employee_id = ?", worker.employeeId()))
                .isEqualTo(1);
    }

    @Test
    void lateEventsRecomputeTheDayFromWhenTheyHappened() throws Exception {
        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site), located(WORK_STOP, "2026-11-26T16:00"));
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes")).isEqualTo(540);

        clock.setBerlin("2026-11-27T09:00");
        String late = api.sync(worker, event(BREAK_START, "2026-11-26T12:00"), event(BREAK_END, "2026-11-26T12:30"));

        assertThat(AttendanceTestClient.<List<String>>read(late, "$.results[*].status")).containsOnly("ACCEPTED");
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes")).isEqualTo(510);
    }

    @Test
    void anEarlierRejectedEventCountsOnceTheEventsBeforeItArrive() throws Exception {
        String orphan = api.sync(worker, event(BREAK_END, "2026-11-26T10:30"));
        UUID breakEnd = UUID.fromString(read(orphan, "$.results[0].eventId"));
        assertThat(statusOf(breakEnd)).isEqualTo("REJECTED");

        api.sync(worker, located(WORK_START, "2026-11-26T07:00", site), event(BREAK_START, "2026-11-26T10:00"),
                located(WORK_STOP, "2026-11-26T15:00"));

        assertThat(statusOf(breakEnd)).isEqualTo("ACCEPTED");
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.breakMinutes")).isEqualTo(30);
    }

    @Test
    void concurrentBatchesOfOneEmployeeAreSerialised() throws Exception {
        String bearer = api.employee(worker);
        List<Map<String, Object>> morning = List.of(located(WORK_START, "2026-11-26T07:00", site),
                located(WORK_STOP, "2026-11-26T11:00"));
        List<Map<String, Object>> afternoon = List.of(located(WORK_START, "2026-11-26T12:00", site),
                located(WORK_STOP, "2026-11-26T16:00"));

        List<MvcResult> results = concurrently(
                () -> api.syncRaw(bearer, clock.instant(), morning).andReturn(),
                () -> api.syncRaw(bearer, clock.instant(), afternoon).andReturn(),
                () -> api.syncRaw(bearer, clock.instant(), morning).andReturn());

        List<String> statuses = new ArrayList<>();
        for (MvcResult result : results) {
            assertThat(result.getResponse().getStatus()).isEqualTo(200);
            statuses.addAll(read(result.getResponse().getContentAsString(), "$.results[*].status"));
        }
        assertThat(statuses).filteredOn("ACCEPTED"::equals).hasSize(4);
        assertThat(statuses).filteredOn("DUPLICATE"::equals).hasSize(2);
        assertThat(count("select count(*) from attendance_events where employee_id = ? and status = 'ACCEPTED'",
                worker.employeeId())).isEqualTo(4);
        assertThat(count("select count(*) from work_sessions where employee_id = ? and end_kind = 'STOPPED'",
                worker.employeeId())).isEqualTo(2);
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes")).isEqualTo(480);
    }

    @Test
    void flagsStartsAndStopsTheSupervisorMustCheck() throws Exception {
        UUID otherSite = data.jobSite(data.project(TestData.unique("P"), "ACTIVE"), TestData.unique("Lot"), true);
        Map<String, Object> noFix = event(WORK_START, "2026-11-25T07:00");
        noFix.put("location", Map.of("status", "UNAVAILABLE"));
        Map<String, Object> wrongSite = located(WORK_START, "2026-11-26T07:00", otherSite);

        String body = api.sync(worker, noFix, event(WORK_STOP, "2026-11-25T15:00"), wrongSite,
                located(WORK_STOP, "2026-11-26T15:00"));

        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].status"))
                .containsExactly("NEEDS_REVIEW", "NEEDS_REVIEW", "NEEDS_REVIEW", "ACCEPTED");
        assertThat(AttendanceTestClient.<String>read(body, "$.results[2].code"))
                .isEqualTo("ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE");
        // Flagged events count until a supervisor decides.
        String day = api.day(worker, "2026-11-25");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(480);
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses")).contains("NEEDS_REVIEW");
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.sessions[0].flags")).contains("NEEDS_REVIEW");
        assertThat(applicationEvents.stream(AttendanceSyncProblem.class)).singleElement()
                .satisfies(problem -> assertThat(problem.eventIds()).hasSize(3));
    }

    @Test
    void storesInvalidEventsAsRejected() throws Exception {
        Map<String, Object> badZone = event(WORK_START, "2026-11-26T07:00");
        badZone.put("timeZone", "Mars/Olympus");
        Map<String, Object> fromTheFuture = event(WORK_START, clock.instant().plusSeconds(600));
        Map<String, Object> voidWithoutTarget = event(VOID, "2026-11-26T07:01");

        String body = api.sync(worker, badZone, voidWithoutTarget, fromTheFuture);

        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].status")).containsOnly("REJECTED");
        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].code")).containsOnly("VALIDATION_FAILED");
        assertThat(count("select count(*) from attendance_events where employee_id = ? and status = 'REJECTED'",
                worker.employeeId())).isEqualTo(3);
        assertThat(AttendanceTestClient.<String>read(body, "$.status.state")).isEqualTo("NOT_WORKING");
    }

    @Test
    void flagsALargeDeviceClockSkew() throws Exception {
        Instant deviceNow = clock.instant().plus(Duration.ofMinutes(30));
        String body = api.syncRaw(api.employee(worker), deviceNow,
                        List.of(located(WORK_START, "2026-11-26T07:00", site)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertThat(AttendanceTestClient.<String>read(body, "$.results[0].status")).isEqualTo("NEEDS_REVIEW");
        Map<String, Object> stored = jdbc.queryForMap(
                "select clock_skew_seconds, large_clock_skew, received_at, client_sent_at from attendance_events "
                        + "where employee_id = ?", worker.employeeId());
        assertThat(stored.get("clock_skew_seconds")).isEqualTo(1800L);
        assertThat(stored.get("large_clock_skew")).isEqualTo(true);
    }

    @Test
    void voidUndoesAStart() throws Exception {
        Map<String, Object> start = located(WORK_START, "2026-11-26T16:58", site);
        Map<String, Object> undo = event(VOID, "2026-11-26T16:58:03");
        undo.put("voidsClientEventId", start.get("clientEventId"));

        String body = api.sync(worker, start, undo);

        assertThat(AttendanceTestClient.<List<String>>read(body, "$.results[*].status")).containsOnly("ACCEPTED");
        assertThat(AttendanceTestClient.<String>read(body, "$.status.state")).isEqualTo("NOT_WORKING");
        assertThat(statusOf(UUID.fromString(read(body, "$.results[0].eventId")))).isEqualTo("VOIDED");
        assertThat(count("select count(*) from work_sessions where employee_id = ?", worker.employeeId())).isZero();
    }

    @Test
    void theAppLearnsTheVerdictOnlyForItsOwnEvents() throws Exception {
        Map<String, Object> noFix = event(WORK_START, "2026-11-26T07:00");
        noFix.put("location", Map.of("status", "UNAVAILABLE"));
        Map<String, Object> stop = located(WORK_STOP, "2026-11-26T15:00");
        Map<String, Object> orphan = event(BREAK_END, "2026-11-26T15:30");
        String synced = api.sync(worker, noFix, stop, orphan);
        UUID flagged = UUID.fromString(read(synced, "$.results[0].eventId"));
        List<Object> ids = List.of(noFix.get("clientEventId"), stop.get("clientEventId"),
                orphan.get("clientEventId"), UUID.randomUUID().toString());
        String path = "/api/v1/me/attendance/events/status";

        String before = api.postRaw(api.employee(worker), path, Map.of("clientEventIds", ids))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<List<String>>read(before, "$[*].clientEventId"))
                .containsExactly((String) ids.get(0), (String) ids.get(1), (String) ids.get(2));
        assertThat(AttendanceTestClient.<List<String>>read(before, "$[*].status"))
                .containsExactly("NEEDS_REVIEW", "ACCEPTED", "REJECTED");
        assertThat(AttendanceTestClient.<String>read(before, "$[2].code")).isEqualTo("ATTENDANCE_INVALID_TRANSITION");

        api.postRaw(api.bearer(data.account("HR_MANAGER"), "HR_MANAGER"), "/api/v1/attendance/events/{id}/resolve",
                Map.of("decision", "ACCEPT"), flagged).andExpect(status().isOk());
        String after = api.postRaw(api.employee(worker), path, Map.of("clientEventIds", ids))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<String>read(after, "$[0].status")).isEqualTo("ACCEPTED");

        // Another employee asking for these IDs learns nothing.
        api.postRaw(api.employee(data.account("EMPLOYEE")), path, Map.of("clientEventIds", ids))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        api.postRaw("", path, Map.of("clientEventIds", ids)).andExpect(status().isUnauthorized());
        api.postRaw(api.employee(worker), path, Map.of("clientEventIds", List.of()))
                .andExpect(status().isBadRequest());
        List<String> tooMany = new ArrayList<>();
        for (int i = 0; i < 201; i++) {
            tooMany.add(UUID.randomUUID().toString());
        }
        api.postRaw(api.employee(worker), path, Map.of("clientEventIds", tooMany))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void onlyTheSignedInEmployeeCanSync() throws Exception {
        List<Map<String, Object>> batch = List.of(located(WORK_START, "2026-11-26T07:00", site));
        api.syncRaw("", clock.instant(), batch).andExpect(status().isUnauthorized());

        Account payroll = data.account("PAYROLL");
        api.syncRaw(api.bearer(payroll, "PAYROLL"), clock.instant(), batch)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));

        api.syncRaw(api.employee(worker), clock.instant(), List.of())
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(count("select count(*) from attendance_events where employee_id in (?, ?)", worker.employeeId(),
                payroll.employeeId())).isZero();
    }

    @Test
    void unsyncedEventsOfOneEmployeeNeverLandOnAnother() throws Exception {
        Account colleague = data.account("EMPLOYEE");
        Map<String, Object> start = located(WORK_START, "2026-11-26T07:00", site);
        api.sync(worker, start);

        String replayByColleague = api.sync(colleague, start);

        // Same clientEventId from another account is a different event: stored for the colleague, not a replay.
        assertThat(AttendanceTestClient.<String>read(replayByColleague, "$.results[0].status")).isNotEqualTo("DUPLICATE");
        assertThat(count("select count(*) from attendance_events where employee_id = ?", worker.employeeId()))
                .isEqualTo(1);
        assertThat(count("select count(*) from attendance_events where employee_id = ?", colleague.employeeId()))
                .isEqualTo(1);
    }

    @Test
    void databaseConstraintsHold() {
        UUID eventId = UUID.randomUUID();
        UUID clientId = UUID.randomUUID();
        String insert = """
                insert into attendance_events (id, employee_id, client_event_id, source, type, occurred_at,
                    effective_at, received_at, time_zone, device_id, gate, status, location_status, latitude, longitude)
                values (?, ?, ?, 'DEVICE', 'WORK_START', now(), now(), now(), 'Europe/Berlin', 'd', 'ACCEPT',
                    'ACCEPTED', ?, ?, ?)""";
        jdbc.update(insert, eventId, worker.employeeId(), clientId, "CAPTURED", 51.0, 12.0);

        assertThatThrownBy(() -> jdbc.update(insert, UUID.randomUUID(), worker.employeeId(), clientId, null, null,
                null)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(insert, UUID.randomUUID(), worker.employeeId(), UUID.randomUUID(),
                "UNAVAILABLE", 51.0, 12.0)).isInstanceOf(DataIntegrityViolationException.class);

        UUID secondStart = UUID.randomUUID();
        jdbc.update(insert, secondStart, worker.employeeId(), UUID.randomUUID(), null, null, null);
        String session = """
                insert into work_sessions (id, employee_id, work_date, started_at, end_kind)
                values (?, ?, date '2026-11-26', now(), 'OPEN')""";
        jdbc.update(session, eventId, worker.employeeId());
        assertThatThrownBy(() -> jdbc.update(session, secondStart, worker.employeeId()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                insert into work_sessions (id, employee_id, work_date, started_at, ended_at, end_kind)
                values (?, ?, date '2026-11-26', now(), now() - interval '1 hour', 'STOPPED')""",
                secondStart, worker.employeeId())).isInstanceOf(DataIntegrityViolationException.class);

        // Keep the scheduled checks of other tests away from these hand-made rows.
        jdbc.update("delete from work_sessions where employee_id = ?", worker.employeeId());
        jdbc.update("delete from attendance_events where employee_id = ?", worker.employeeId());
    }

    @SafeVarargs
    private static List<MvcResult> concurrently(Callable<MvcResult>... calls) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(calls.length);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<MvcResult>> futures = new ArrayList<>();
            for (Callable<MvcResult> call : calls) {
                futures.add(executor.submit(() -> {
                    go.await();
                    return call.call();
                }));
            }
            go.countDown();
            List<MvcResult> results = new ArrayList<>();
            for (Future<MvcResult> future : futures) {
                results.add(future.get(60, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            executor.shutdownNow();
        }
    }
}
