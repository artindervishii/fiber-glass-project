package com.fiberglassaa.corrections;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.AttendanceTestClient.read;
import static com.fiberglassaa.attendance.MutableClock.berlin;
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
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import java.sql.Timestamp;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.web.servlet.ResultActions;

/** Correction requests from the form to the changed timesheet, with scope checks and history. */
class TimeCorrectionIntegrationTest extends AttendanceIntegrationTestBase {

    private static final String MINE = "/api/v1/me/time-corrections";
    private static final String REVIEW = "/api/v1/time-corrections";

    @Autowired
    ApplicationEvents applicationEvents;

    Account worker;
    Account supervisor;
    UUID team;
    UUID site;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T13:00");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        site = assignedJobSite(worker.employeeId());
    }

    @Test
    void aForgottenClockOutIsFixedThroughApproval() throws Exception {
        UUID session = missedClockOut();

        String created = create(worker, request("2026-11-26", session, "MISSING_END", null, "2026-11-26T16:20", 45,
                "FORGOT_TO_STOP")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID correction = UUID.fromString(read(created, "$.id"));
        assertThat(AttendanceTestClient.<String>read(created, "$.status")).isEqualTo("PENDING");
        assertThat(AttendanceTestClient.<String>read(created, "$.original.startAt"))
                .isEqualTo(berlin("2026-11-26T07:05").toString());
        assertThat(AttendanceTestClient.<Map<String, Object>>read(created, "$.original")).doesNotContainKey("endAt");
        assertThat(AttendanceTestClient.<Integer>read(created, "$.original.breakMinutes")).isEqualTo(45);
        assertThat(AttendanceTestClient.<Integer>read(created, "$.requestedWorkedMinutes")).isEqualTo(510);
        assertThat(AttendanceTestClient.<String>read(created, "$.reviewerName")).contains(supervisor.employeeNumber());

        assertThat(AttendanceTestClient.<List<Object>>read(api.myStatus(worker), "$.openIssues")).isEmpty();
        String pendingDay = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<List<String>>read(pendingDay, "$.statuses")).contains("CORRECTION_PENDING");
        assertThat(AttendanceTestClient.<String>read(pendingDay, "$.corrections[0].status")).isEqualTo("PENDING");

        String reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        String queue = api.fetch(reviewer, REVIEW + "?status=PENDING");
        assertThat(AttendanceTestClient.<List<String>>read(queue, "$.items[*].id")).contains(correction.toString());

        api.postRaw(reviewer, REVIEW + "/{id}/approve", Map.of("response", "Matches the site log"), correction)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.response").value("Matches the site log"))
                .andExpect(jsonPath("$.decidedByName").value(org.hamcrest.Matchers.containsString(
                        supervisor.employeeNumber())));

        String day = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(510);
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.statuses")).isEmpty();
        assertThat(AttendanceTestClient.<String>read(day, "$.sessions[0].endedAt"))
                .isEqualTo(berlin("2026-11-26T16:20").toString());
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.sessions[0].flags")).contains("CORRECTED");

        // The system stop keeps its original time; the correction is stored next to it.
        Map<String, Object> stop = jdbc.queryForMap("""
                select occurred_at, corrected_occurred_at, status from attendance_events
                where employee_id = ? and source = 'SYSTEM'""", worker.employeeId());
        assertThat(((Timestamp) stop.get("occurred_at")).toInstant()).isEqualTo(berlin("2026-11-27T00:00"));
        assertThat(((Timestamp) stop.get("corrected_occurred_at")).toInstant()).isEqualTo(berlin("2026-11-26T16:20"));
        assertThat(stop.get("status")).isEqualTo("ACCEPTED");

        assertThat(applicationEvents.stream(TimeCorrectionDecided.class)
                .filter(e -> e.correctionId().equals(correction)))
                .singleElement().satisfies(e -> {
                    assertThat(e.decision()).isEqualTo(Decision.APPROVED);
                    assertThat(e.date()).isEqualTo(java.time.LocalDate.of(2026, 11, 26));
                    assertThat(e.employeeId()).isEqualTo(worker.employeeId());
                    assertThat(e.decidedByEmployeeId()).isEqualTo(supervisor.employeeId());
                });
        assertThat(count("select count(*) from audit_events where entity_id = ? and action in "
                + "('TIME_CORRECTION_REQUESTED', 'TIME_CORRECTION_APPROVED')", correction)).isEqualTo(2);
        assertThat(count("select count(*) from audit_events where entity_id = ? and action = 'ATTENDANCE_CORRECTED'",
                session)).isEqualTo(1);

        api.postRaw(reviewer, REVIEW + "/{id}/approve", Map.of(), correction)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CORRECTION_NOT_PENDING"));
    }

    @Test
    void thePreviewEqualsTheDayAfterApprovalAndStoresNothing() throws Exception {
        UUID session = missedClockOut();
        Map<String, Object> body = request("2026-11-26", session, "MISSING_END", null, "2026-11-26T16:20", 45,
                "FORGOT_TO_STOP");
        int eventsBefore = count("select count(*) from attendance_events where employee_id = ?", worker.employeeId());
        int auditBefore = count("select count(*) from audit_events where subject_employee_id = ?", worker.employeeId());

        String preview = api.postRaw(api.employee(worker), MINE + "/preview", body)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertThat(AttendanceTestClient.<Integer>read(preview, "$.currentWorkedMinutes")).isZero();
        int requested = read(preview, "$.requestedWorkedMinutes");
        assertThat(requested).isEqualTo(510);
        assertThat(count("select count(*) from attendance_events where employee_id = ?", worker.employeeId()))
                .isEqualTo(eventsBefore);
        assertThat(count("select count(*) from audit_events where subject_employee_id = ?", worker.employeeId()))
                .isEqualTo(auditBefore);
        assertThat(count("select count(*) from time_corrections where employee_id = ?", worker.employeeId())).isZero();
        assertThat(AttendanceTestClient.<List<String>>read(api.day(worker, "2026-11-26"), "$.statuses"))
                .contains("MISSING_CLOCK_OUT");

        String created = create(worker, body).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        assertThat(AttendanceTestClient.<Integer>read(created, "$.requestedWorkedMinutes")).isEqualTo(requested);
        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(),
                UUID.fromString(read(created, "$.id"))).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes"))
                .isEqualTo(requested);
    }

    @Test
    void aBreakThatNeverEndedKeepsTheRecordedTotalWhenTheEndIsCorrected() throws Exception {
        String body = api.sync(worker, located(WORK_START, "2026-11-26T07:05", site),
                event(BREAK_START, "2026-11-26T09:00"), event(BREAK_END, "2026-11-26T09:15"),
                event(BREAK_START, "2026-11-26T12:10"));
        UUID session = UUID.fromString(read(body, "$.results[0].eventId"));
        clock.setBerlin("2026-11-28T08:00");
        api.myStatus(worker);
        Map<String, Object> request = request("2026-11-26", session, "MISSING_END", null, "2026-11-26T16:20", null,
                "FORGOT_TO_STOP");

        String preview = api.postRaw(api.employee(worker), MINE + "/preview", request)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String created = create(worker, request).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(),
                UUID.fromString(read(created, "$.id"))).andExpect(status().isOk());

        // Only the 15-minute break that ended counts: 07:05-16:20 is 555 minutes, minus 15.
        assertThat(AttendanceTestClient.<Integer>read(created, "$.original.breakMinutes")).isEqualTo(15);
        assertThat(AttendanceTestClient.<Integer>read(preview, "$.requestedWorkedMinutes")).isEqualTo(540);
        String day = api.day(worker, "2026-11-26");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(540);
        assertThat(AttendanceTestClient.<Integer>read(day, "$.breakMinutes")).isEqualTo(15);
    }

    @Test
    void aBreakPreviewMatchesTheApprovedDayWithOtherSessions() throws Exception {
        clock.setBerlin("2026-11-26T18:00");
        String synced = api.sync(worker, located(WORK_START, "2026-11-26T06:00", site),
                located(WORK_STOP, "2026-11-26T08:00"), located(WORK_START, "2026-11-26T09:00", site),
                event(BREAK_START, "2026-11-26T12:00"), event(BREAK_END, "2026-11-26T12:30"),
                located(WORK_STOP, "2026-11-26T17:00"));
        UUID session = UUID.fromString(read(synced, "$.results[2].eventId"));
        Map<String, Object> body = request("2026-11-26", session, "WRONG_BREAK", null, null, 60, "FORGOT_BREAK");

        String preview = api.postRaw(api.employee(worker), MINE + "/preview", body)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<Integer>read(preview, "$.currentWorkedMinutes")).isEqualTo(120 + 450);
        assertThat(AttendanceTestClient.<Integer>read(preview, "$.requestedWorkedMinutes")).isEqualTo(120 + 420);

        String created = create(worker, body).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(),
                UUID.fromString(read(created, "$.id"))).andExpect(status().isOk());
        assertThat(AttendanceTestClient.<Integer>read(api.day(worker, "2026-11-26"), "$.workedMinutes"))
                .isEqualTo(AttendanceTestClient.<Integer>read(preview, "$.requestedWorkedMinutes"));
    }

    @Test
    void thePreviewFailsLikeTheRequest() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        String synced = api.sync(worker, located(WORK_START, "2026-11-24T07:00", site),
                located(WORK_STOP, "2026-11-24T15:00"));
        UUID session = UUID.fromString(read(synced, "$.results[0].eventId"));
        String bearer = api.employee(worker);

        api.postRaw(bearer, MINE + "/preview", request("2026-11-24", null, "MISSING_START", "2026-11-24T14:00",
                        "2026-11-24T16:00", null, "FORGOT_TO_START"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("CORRECTION_INVALID"));
        api.postRaw(bearer, MINE + "/preview", request("2026-11-24", session, "MISSING_END", null, null, null,
                        "FORGOT_TO_STOP"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("requested.endAt"));
        create(worker, request("2026-11-24", session, "WRONG_TIMES", null, "2026-11-24T15:30", null, "OTHER"))
                .andExpect(status().isCreated());
        api.postRaw(bearer, MINE + "/preview", request("2026-11-24", session, "WRONG_BREAK", null, null, 30,
                "FORGOT_BREAK")).andExpect(status().isConflict());
        api.postRaw(api.bearer(data.account("PAYROLL"), "PAYROLL"), MINE + "/preview",
                request("2026-11-24", session, "WRONG_BREAK", null, null, 30, "FORGOT_BREAK"))
                .andExpect(status().isForbidden());
    }

    @Test
    void aCorrectionNeverLeavesARecordedBreakOutsideItsSession() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        String synced = api.sync(worker, located(WORK_START, "2026-11-24T07:00", site),
                event(BREAK_START, "2026-11-24T12:00"), event(BREAK_END, "2026-11-24T12:30"),
                located(WORK_STOP, "2026-11-24T16:00"));
        UUID session = UUID.fromString(read(synced, "$.results[0].eventId"));
        List<UUID> breakEvents = List.of(UUID.fromString(read(synced, "$.results[1].eventId")),
                UUID.fromString(read(synced, "$.results[2].eventId")));
        String bearer = api.employee(worker);

        // A stop during the break or before it, and a start after the break began, are refused on the changed time.
        for (String end : List.of("2026-11-24T12:15", "2026-11-24T11:00")) {
            Map<String, Object> body = request("2026-11-24", session, "WRONG_TIMES", null, end, null, "OTHER");
            api.postRaw(bearer, MINE + "/preview", body).andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("CORRECTION_INVALID"))
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("requested.endAt"))
                    .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
            create(worker, body).andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("CORRECTION_INVALID"))
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("requested.endAt"));
        }
        create(worker, request("2026-11-24", session, "WRONG_TIMES", "2026-11-24T12:10", null, null, "OTHER"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("CORRECTION_INVALID"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("requested.startAt"));
        assertThat(count("select count(*) from time_corrections where employee_id = ?", worker.employeeId())).isZero();
        assertThat(breakEvents).allSatisfy(id -> assertThat(statusOf(id)).isEqualTo("ACCEPTED"));

        // Stopping when the break ended keeps the break inside the session.
        String created = create(worker, request("2026-11-24", session, "WRONG_TIMES", null, "2026-11-24T12:30", null,
                "OTHER")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(),
                UUID.fromString(read(created, "$.id"))).andExpect(status().isOk());
        assertThat(breakEvents).allSatisfy(id -> assertThat(statusOf(id)).isEqualTo("ACCEPTED"));
        String day = api.day(worker, "2026-11-24");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(330 - 30);
        assertThat(AttendanceTestClient.<Integer>read(day, "$.breakMinutes")).isEqualTo(30);
    }

    @Test
    void approvalChecksTheCorrectionAgainstEventsRecordedSinceItWasRequested() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        String synced = api.sync(worker, located(WORK_START, "2026-11-25T07:00", site),
                located(WORK_STOP, "2026-11-25T16:00"));
        UUID session = UUID.fromString(read(synced, "$.results[0].eventId"));
        String created = create(worker, request("2026-11-25", session, "WRONG_TIMES", null, "2026-11-25T12:15", null,
                "OTHER")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID correction = UUID.fromString(read(created, "$.id"));

        // A phone that was offline sends the day's break afterwards; it fits the recorded session.
        String late = api.sync(worker, event(BREAK_START, "2026-11-25T12:00"), event(BREAK_END, "2026-11-25T12:30"));
        List<UUID> breakEvents = List.of(UUID.fromString(read(late, "$.results[0].eventId")),
                UUID.fromString(read(late, "$.results[1].eventId")));
        assertThat(breakEvents).allSatisfy(id -> assertThat(statusOf(id)).isEqualTo("ACCEPTED"));

        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(), correction)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("CORRECTION_INVALID"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("requested.endAt"));

        // Nothing changed: the request still waits, the break still counts and the session still ends at 16:00.
        assertThat(AttendanceTestClient.<String>read(api.fetch(api.employee(worker), MINE + "/{id}", correction),
                "$.status")).isEqualTo("PENDING");
        assertThat(breakEvents).allSatisfy(id -> assertThat(statusOf(id)).isEqualTo("ACCEPTED"));
        String day = api.day(worker, "2026-11-25");
        assertThat(AttendanceTestClient.<String>read(day, "$.sessions[0].endedAt"))
                .isEqualTo(berlin("2026-11-25T16:00").toString());
        assertThat(AttendanceTestClient.<Integer>read(day, "$.breakMinutes")).isEqualTo(30);
        assertThat(count("select count(*) from audit_events where entity_id = ? and action = 'ATTENDANCE_CORRECTED'",
                session)).isZero();
    }

    @Test
    void aForgottenSessionIsAdded() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        String created = create(worker, request("2026-11-25", null, "MISSING_START", "2026-11-25T08:00",
                "2026-11-25T12:00", null, "FORGOT_TO_START"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<Map<String, Object>>read(created, "$")).doesNotContainKey("original");
        assertThat(AttendanceTestClient.<Integer>read(created, "$.requestedWorkedMinutes")).isEqualTo(240);

        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(),
                UUID.fromString(read(created, "$.id"))).andExpect(status().isOk());

        String day = api.day(worker, "2026-11-25");
        assertThat(AttendanceTestClient.<Integer>read(day, "$.workedMinutes")).isEqualTo(240);
        assertThat(AttendanceTestClient.<List<String>>read(day, "$.sessions[0].flags")).contains("CORRECTED");
    }

    @Test
    void requestsAreCheckedAgainstTheDay() throws Exception {
        clock.setBerlin("2026-11-26T17:00");
        String synced = api.sync(worker, located(WORK_START, "2026-11-24T07:00", site),
                located(WORK_STOP, "2026-11-24T15:00"));
        UUID session = UUID.fromString(read(synced, "$.results[0].eventId"));

        create(worker, request("2026-11-24", session, "MISSING_END", null, null, null, "FORGOT_TO_STOP"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("requested.endAt"));
        create(worker, request("2026-11-24", null, "MISSING_START", "2026-11-24T14:00", "2026-11-24T16:00", null,
                "FORGOT_TO_START")).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("CORRECTION_INVALID"));
        create(worker, request("2026-11-24", session, "WRONG_TIMES", "2026-11-23T07:00", null, null, "OTHER"))
                .andExpect(status().isUnprocessableContent());
        create(worker, request("2026-11-24", session, "WRONG_TIMES", "2026-11-24T07:00", null, null, "OTHER"))
                .andExpect(status().isUnprocessableContent());
        create(worker, request("2026-11-26", null, "MISSING_START", "2026-11-26T16:00", "2026-11-26T18:00", null,
                "FORGOT_TO_START")).andExpect(status().isUnprocessableContent());
        Account colleague = data.account("EMPLOYEE");
        create(colleague, request("2026-11-24", session, "WRONG_TIMES", null, "2026-11-24T16:00", null, "OTHER"))
                .andExpect(status().isUnprocessableContent());

        create(worker, request("2026-11-24", session, "WRONG_TIMES", null, "2026-11-24T15:30", null, "OTHER"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requestedWorkedMinutes").value(510))
                .andExpect(jsonPath("$.original.endAt").value(berlin("2026-11-24T15:00").toString()));
        create(worker, request("2026-11-24", session, "WRONG_BREAK", null, null, 30, "FORGOT_BREAK"))
                .andExpect(status().isConflict());
    }

    @Test
    void employeesCancelAndReviewersReject() throws Exception {
        UUID session = missedClockOut();
        UUID first = UUID.fromString(read(create(worker, request("2026-11-26", session, "MISSING_END", null,
                "2026-11-26T16:20", 45, "FORGOT_TO_STOP")).andReturn().getResponse().getContentAsString(), "$.id"));
        String bearer = api.employee(worker);
        String reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");

        api.postRaw(bearer, MINE + "/{id}/cancel", Map.of(), first)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        api.postRaw(bearer, MINE + "/{id}/cancel", Map.of(), first)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CORRECTION_NOT_PENDING"));
        api.postRaw(reviewer, REVIEW + "/{id}/approve", Map.of(), first)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CORRECTION_NOT_PENDING"));

        UUID second = UUID.fromString(read(create(worker, request("2026-11-26", session, "MISSING_END", null,
                "2026-11-26T16:20", 45, "FORGOT_TO_STOP")).andReturn().getResponse().getContentAsString(), "$.id"));
        api.postRaw(reviewer, REVIEW + "/{id}/reject", Map.of("response", "The crew left at 15:50.",
                        "proposal", Map.of("endAt", berlin("2026-11-26T15:50").toString())), second)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));

        String rejected = api.fetch(bearer, MINE + "/{id}", second);
        assertThat(AttendanceTestClient.<String>read(rejected, "$.reviewerProposal.endAt"))
                .isEqualTo(berlin("2026-11-26T15:50").toString());
        assertThat(AttendanceTestClient.<String>read(rejected, "$.response")).isEqualTo("The crew left at 15:50.");
        assertThat(AttendanceTestClient.<String>read(rejected, "$.reviewerName")).contains(supervisor.employeeNumber());
        assertThat(applicationEvents.stream(TimeCorrectionDecided.class).filter(e -> e.correctionId().equals(second)))
                .singleElement().satisfies(e -> assertThat(e.decision()).isEqualTo(Decision.REJECTED));
        assertThat(AttendanceTestClient.<List<String>>read(api.day(worker, "2026-11-26"), "$.statuses"))
                .contains("MISSING_CLOCK_OUT");

        // "Request again with 15:50".
        create(worker, request("2026-11-26", session, "MISSING_END", null, "2026-11-26T15:50", 45, "FORGOT_TO_STOP"))
                .andExpect(status().isCreated());
        String mine = api.fetch(bearer, MINE + "?status=REJECTED");
        assertThat(AttendanceTestClient.<List<String>>read(mine, "$.items[*].id")).containsExactly(second.toString());
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(bearer, MINE), "$.totalItems")).isEqualTo(3);
    }

    @Test
    void requestsStayWithinTheEmployeeAndTheirSupervisors() throws Exception {
        UUID session = missedClockOut();
        UUID correction = UUID.fromString(read(create(worker, request("2026-11-26", session, "MISSING_END", null,
                "2026-11-26T16:20", 45, "FORGOT_TO_STOP")).andReturn().getResponse().getContentAsString(), "$.id"));

        Account colleague = data.account("EMPLOYEE");
        String colleagueBearer = api.employee(colleague);
        api.getRaw(colleagueBearer, MINE + "/{id}", correction).andExpect(status().isNotFound());
        api.getRaw(colleagueBearer, REVIEW + "/{id}", correction).andExpect(status().isForbidden());
        api.postRaw(colleagueBearer, MINE + "/{id}/cancel", Map.of(), correction).andExpect(status().isNotFound());
        api.postRaw(colleagueBearer, REVIEW + "/{id}/approve", Map.of(), correction).andExpect(status().isForbidden());

        Account otherSupervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID otherTeam = data.team(TestData.unique("Crew"), true);
        data.supervisor(otherTeam, otherSupervisor.employeeId());
        data.member(otherTeam, colleague.employeeId());
        String otherBearer = api.bearer(otherSupervisor, "SUPERVISOR", "EMPLOYEE");
        api.getRaw(otherBearer, REVIEW + "/{id}", correction).andExpect(status().isForbidden());
        api.postRaw(otherBearer, REVIEW + "/{id}/reject", Map.of(), correction).andExpect(status().isForbidden());
        assertThat(AttendanceTestClient.<List<String>>read(api.fetch(otherBearer, REVIEW), "$.items[*].id"))
                .doesNotContain(correction.toString());

        // A supervisor never decides their own request.
        String supervisorBearer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        clock.setBerlin("2026-11-27T08:00");
        String own = api.sync(supervisorBearer, List.of(located(WORK_START, "2026-11-27T07:00"),
                located(WORK_STOP, "2026-11-27T07:50")));
        UUID ownSession = UUID.fromString(read(own, "$.results[0].eventId"));
        UUID ownCorrection = UUID.fromString(read(api.postRaw(supervisorBearer, MINE, request("2026-11-27", ownSession,
                        "WRONG_TIMES", "2026-11-27T06:30", null, null, "OTHER"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        api.postRaw(api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE"), REVIEW + "/{id}/approve", Map.of(), ownCorrection)
                .andExpect(status().isForbidden());
        String hrBearer = api.bearer(data.account("HR_MANAGER"), "HR_MANAGER");
        api.postRaw(hrBearer, REVIEW + "/{id}/approve", Map.of(), ownCorrection).andExpect(status().isOk());

        api.getRaw("", MINE).andExpect(status().isUnauthorized());
    }

    /** A session started 07:05 with a 45-minute break and never stopped; the next morning it was stopped by the system. */
    private UUID missedClockOut() throws Exception {
        String body = api.sync(worker, located(WORK_START, "2026-11-26T07:05", site),
                event(BREAK_START, "2026-11-26T12:10"), event(BREAK_END, "2026-11-26T12:55"));
        clock.setBerlin("2026-11-27T07:30");
        api.myStatus(worker);
        return UUID.fromString(read(body, "$.results[0].eventId"));
    }

    private ResultActions create(Account account, Map<String, Object> body) throws Exception {
        return api.postRaw(api.employee(account), MINE, body);
    }

    private static Map<String, Object> request(String date, @Nullable UUID sessionId, String type,
                                               @Nullable String startAt, @Nullable String endAt,
                                               @Nullable Integer breakMinutes, String reason) {
        Map<String, Object> requested = new HashMap<>();
        if (startAt != null) {
            requested.put("startAt", berlin(startAt).toString());
        }
        if (endAt != null) {
            requested.put("endAt", berlin(endAt).toString());
        }
        if (breakMinutes != null) {
            requested.put("breakMinutes", breakMinutes);
        }
        Map<String, Object> body = new HashMap<>();
        body.put("date", date);
        if (sessionId != null) {
            body.put("sessionId", sessionId.toString());
        }
        body.put("type", type);
        body.put("requested", requested);
        body.put("reasonCode", reason);
        return body;
    }
}
