package com.fiberglassaa.reports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.GreenMailConfiguration;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import com.icegreen.greenmail.util.GreenMail;
import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.MimeMessage;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/**
 * Scheduled exports: saved with the caller's filters, run as the owner with the access they hold at run time, landing
 * in the owner's history with an alert and an email that links to the history (never the file).
 */
class ReportScheduleFlowTest extends AttendanceIntegrationTestBase {

    private static final String SCHEDULES = "/api/v1/reports/schedules";

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    GreenMail greenMail;

    @Autowired
    ReportScheduleRunner runner;

    Account worker;
    Account supervisor;
    String reviewer;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        UUID site = assignedJobSite(worker.employeeId());
        for (String date : List.of("2026-11-23", "2026-11-24")) {
            api.sync(worker, located(WORK_START, date + "T07:00", site), event(BREAK_START, date + "T12:00"),
                    event(BREAK_END, date + "T12:30"), located(WORK_STOP, date + "T15:30"));
        }
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    @Test
    void aWeeklyScheduleRunsAsItsOwnerAndTellsThemWhereTheFileIs() throws Exception {
        Map<String, Object> schedule = weekly("Crew hours");
        String created = api.postRaw(reviewer, SCHEDULES, schedule).andExpect(status().isCreated())
                .andExpect(jsonPath("$.timeZone").value("Europe/Berlin"))
                .andExpect(jsonPath("$.nextRunAt").value("2026-11-30T05:00:00Z"))
                .andExpect(jsonPath("$.parameters.from").doesNotExist())
                .andExpect(jsonPath("$.parameters.employeeId").value(worker.employeeId().toString()))
                .andExpect(jsonPath("$.lastExportId").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(AttendanceTestClient.read(created, "$.id"));

        // Monday 06:01: the run covers the previous week.
        clock.setBerlin("2026-11-30T06:01");
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        runner.runDue();
        String after = api.fetch(reviewer, SCHEDULES + "/{id}", id);
        assertThat(AttendanceTestClient.<String>read(after, "$.nextRunAt")).isEqualTo("2026-12-07T05:00:00Z");
        UUID exportId = UUID.fromString(AttendanceTestClient.read(after, "$.lastExportId"));
        String export = awaitDone(exportId);
        assertThat(AttendanceTestClient.<String>read(export, "$.status")).isEqualTo("READY");
        assertThat(AttendanceTestClient.<String>read(export, "$.scheduleId")).isEqualTo(id.toString());
        assertThat(AttendanceTestClient.<String>read(export, "$.parameters.from")).isEqualTo("2026-11-23");
        assertThat(AttendanceTestClient.<String>read(export, "$.parameters.to")).isEqualTo("2026-11-29");
        // Running again in the same minute queues nothing more.
        runner.runDue();
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(reviewer, "/api/v1/reports/exports"),
                "$.totalItems")).isEqualTo(1);

        String alerts = api.fetch(reviewer, "/api/v1/alerts");
        assertThat(AttendanceTestClient.<List<String>>read(alerts,
                "$.items[?(@.type=='REPORT_EXPORT_READY')].target.id")).containsExactly(exportId.toString());
        assertThat(AttendanceTestClient.<List<Object>>read(alerts,
                "$.items[?(@.type=='REPORT_EXPORT_READY')].employee")).isEmpty();
        // Nobody else sees the owner's alert.
        String otherAdmin = api.bearer(data.account("ADMIN"), "ADMIN");
        assertThat(AttendanceTestClient.<List<String>>read(api.fetch(otherAdmin, "/api/v1/alerts?size=200"),
                "$.items[?(@.target.id=='" + exportId + "')].id")).isEmpty();

        MimeMessage mail = awaitMails(supervisor.email(), 1).getFirst();
        // In the owner's language (the company default, German, for these accounts).
        assertThat(mail.getSubject()).isEqualTo("Dein geplanter Export ist fertig");
        String text = GreenMailConfiguration.part(mail, "text/plain");
        assertThat(text).contains("„Crew hours“", "https://admin.fiberglass-aa.test/reports/exports",
                "30 Tage aufbewahrt").doesNotContain(exportId.toString(), "/file");
        assertThat(attachments(mail)).isZero();

        perform(delete(SCHEDULES + "/{id}", id), null).andExpect(status().isNoContent());
        String kept = api.fetch(reviewer, "/api/v1/reports/exports/{id}", exportId);
        assertThat(AttendanceTestClient.<String>read(kept, "$.status")).isEqualTo("READY");
        assertThat(kept).doesNotContain("scheduleId");
    }

    @Test
    void aRunFailsWhenTheOwnerLostAccessAndPausedSchedulesDoNotRun() throws Exception {
        UUID id = UUID.fromString(AttendanceTestClient.read(api.postRaw(reviewer, SCHEDULES, weekly("Lost access"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        jdbc.update("""
                delete from user_roles where user_id = ? and role_id = (select id from roles where code = 'SUPERVISOR')""",
                supervisor.userId());

        clock.setBerlin("2026-11-30T06:01");
        runner.runDue();
        String bearer = api.employee(supervisor);
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        UUID exportId = UUID.fromString(AttendanceTestClient.read(api.fetch(bearer, SCHEDULES + "/{id}", id),
                "$.lastExportId"));
        String export = awaitDone(bearer, exportId);
        assertThat(AttendanceTestClient.<String>read(export, "$.status")).isEqualTo("FAILED");
        assertThat(AttendanceTestClient.<String>read(export, "$.failureCode")).isEqualTo("FORBIDDEN");
        MimeMessage mail = awaitMails(supervisor.email(), 1).getFirst();
        assertThat(mail.getSubject()).isEqualTo("Dein geplanter Export konnte nicht erstellt werden");

        // Paused: no next run, nothing queued however late it gets.
        Map<String, Object> paused = weekly("Lost access");
        paused.put("active", false);
        paused.put("version", AttendanceTestClient.<Integer>read(api.fetch(bearer, SCHEDULES + "/{id}", id),
                "$.version"));
        // Saving checks the report as a run would: without the role the caller may not keep it.
        mvc.perform(withBody(put(SCHEDULES + "/{id}", id), paused).header("Authorization", bearer))
                .andExpect(status().isForbidden());
        jdbc.update("""
                insert into user_roles (user_id, role_id) select ?, id from roles where code = 'SUPERVISOR'""",
                supervisor.userId());
        perform(put(SCHEDULES + "/{id}", id), paused).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.nextRunAt").doesNotExist());
        clock.setBerlin("2026-12-07T06:01");
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
        runner.runDue();
        assertThat(AttendanceTestClient.<String>read(api.fetch(reviewer, SCHEDULES + "/{id}", id), "$.lastExportId"))
                .isEqualTo(exportId.toString());
        perform(delete(SCHEDULES + "/{id}", id), null).andExpect(status().isNoContent());
    }

    @Test
    void schedulesAreCheckedWhenSavedAndPersonal() throws Exception {
        Map<String, Object> noDay = weekly("No day");
        noDay.remove("dayOfWeek");
        api.postRaw(reviewer, SCHEDULES, noDay).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("dayOfWeek"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));

        Map<String, Object> wrongPeriod = weekly("Balances");
        wrongPeriod.put("report", "LEAVE_BALANCES");
        api.postRaw(reviewer, SCHEDULES, wrongPeriod).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("period"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));

        Map<String, Object> outside = weekly("Someone else");
        outside.put("parameters", Map.of("employeeId", data.account("EMPLOYEE").employeeId().toString()));
        api.postRaw(reviewer, SCHEDULES, outside).andExpect(status().isForbidden());

        api.postRaw(api.employee(worker), SCHEDULES, weekly("Mine")).andExpect(status().isForbidden());

        UUID id = UUID.fromString(AttendanceTestClient.read(api.postRaw(reviewer, SCHEDULES, weekly("Monthly"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        api.postRaw(reviewer, SCHEDULES, weekly("MONTHLY ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));

        Map<String, Object> monthly = weekly("Monthly");
        monthly.put("frequency", "MONTHLY");
        monthly.put("dayOfMonth", 1);
        monthly.put("period", "PREVIOUS_MONTH");
        monthly.put("version", 0);
        perform(put(SCHEDULES + "/{id}", id), monthly).andExpect(status().isOk())
                .andExpect(jsonPath("$.nextRunAt").value("2026-12-01T05:00:00Z"))
                .andExpect(jsonPath("$.dayOfWeek").doesNotExist())
                .andExpect(jsonPath("$.version").value(1));
        perform(put(SCHEDULES + "/{id}", id), monthly).andExpect(status().isConflict());

        String other = api.bearer(data.account("SUPERVISOR", "EMPLOYEE"), "SUPERVISOR", "EMPLOYEE");
        api.getRaw(other, SCHEDULES + "/" + id).andExpect(status().isNotFound());
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(other, SCHEDULES), "$.totalItems")).isZero();
        perform(delete(SCHEDULES + "/{id}", id), null).andExpect(status().isNoContent());
    }

    private Map<String, Object> weekly(String name) {
        Map<String, Object> schedule = new HashMap<>();
        schedule.put("name", name);
        schedule.put("report", "WORKING_HOURS");
        schedule.put("format", "CSV");
        schedule.put("parameters", Map.of("employeeId", worker.employeeId().toString()));
        schedule.put("period", "PREVIOUS_WEEK");
        schedule.put("frequency", "WEEKLY");
        schedule.put("dayOfWeek", "MONDAY");
        schedule.put("timeOfDay", "06:00");
        return schedule;
    }

    private String awaitDone(UUID exportId) throws Exception {
        return awaitDone(reviewer, exportId);
    }

    private String awaitDone(String bearer, UUID exportId) throws Exception {
        for (int attempt = 0; attempt < 600; attempt++) {
            String body = api.fetch(bearer, "/api/v1/reports/exports/{id}", exportId);
            String state = AttendanceTestClient.read(body, "$.status");
            if (!state.equals("QUEUED") && !state.equals("RUNNING")) {
                return body;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Export " + exportId + " did not finish");
    }

    private List<MimeMessage> awaitMails(String recipient, int count) throws Exception {
        long deadline = System.currentTimeMillis() + 10_000;
        List<MimeMessage> found = mailsTo(recipient);
        while (found.size() < count && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
            found = mailsTo(recipient);
        }
        assertThat(found).hasSizeGreaterThanOrEqualTo(count);
        return found;
    }

    private List<MimeMessage> mailsTo(String recipient) {
        return Arrays.stream(greenMail.getReceivedMessages()).filter(message -> {
            try {
                return Arrays.stream(message.getRecipients(Message.RecipientType.TO))
                        .anyMatch(address -> address.toString().equalsIgnoreCase(recipient));
            } catch (MessagingException ex) {
                throw new IllegalStateException(ex);
            }
        }).toList();
    }

    private static int attachments(Part part) throws Exception {
        if (Part.ATTACHMENT.equalsIgnoreCase(part.getDisposition())) {
            return 1;
        }
        int found = 0;
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                found += attachments(multipart.getBodyPart(i));
            }
        }
        return found;
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Object body) throws Exception {
        MockHttpServletRequestBuilder withAuth = request.header("Authorization", reviewer);
        return mvc.perform(body == null ? withAuth : withBody(withAuth, body));
    }

    private MockHttpServletRequestBuilder withBody(MockHttpServletRequestBuilder request, Object body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }
}
