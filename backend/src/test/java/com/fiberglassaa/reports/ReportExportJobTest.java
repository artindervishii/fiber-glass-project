package com.fiberglassaa.reports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.reports.api.ReportExportStatus;
import com.fiberglassaa.reports.api.ReportFormat;
import com.fiberglassaa.reports.api.ReportKey;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** Reports v2: catalog, preview, background CSV/XLSX/PDF exports with owner-only, audited downloads and expiry. */
class ReportExportJobTest extends AttendanceIntegrationTestBase {

    private static final Map<String, Object> NOVEMBER = Map.of("from", "2026-11-01", "to", "2026-11-30");

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    ReportExportRepository exports;

    @Autowired
    ReportExportWorker worker;

    @Autowired
    ReportStorage storage;

    @Autowired
    TransactionTemplate transactions;

    Account worker1;
    Account supervisor;
    Account employee;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-27T11:44");
        worker1 = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        employee = data.account("EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker1.employeeId());
        data.supervisor(team, supervisor.employeeId());
        UUID site = assignedJobSite(worker1.employeeId());
        api.sync(worker1, located(WORK_START, "2026-11-24T06:58", site), event(BREAK_START, "2026-11-24T12:00"),
                event(BREAK_END, "2026-11-24T12:30"), located(WORK_STOP, "2026-11-24T16:35"));
    }

    @Test
    void theCatalogListsOnlyReportsTheCallerMayRun() throws Exception {
        perform(get("/api/v1/reports/definitions"), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(12))
                .andExpect(jsonPath("$[0].key").value("TIMESHEET_SUMMARY"))
                .andExpect(jsonPath("$[0].category").value("HOURS"))
                .andExpect(jsonPath("$[0].formats.length()").value(3))
                .andExpect(jsonPath("$[0].maxPeriodDays").value(92))
                .andExpect(jsonPath("$[0].previewRowLimit").value(50))
                .andExpect(jsonPath("$[0].parameters[0].name").value("from"))
                .andExpect(jsonPath("$[0].parameters[0].required").value(true))
                .andExpect(jsonPath("$[0].columns[6].key").value("workedMinutes"))
                .andExpect(jsonPath("$[0].columns[6].type").value("MINUTES"))
                .andExpect(jsonPath("$[2].parameters[4].allowedValues").isArray())
                .andExpect(jsonPath("$[3].maxPeriodDays").doesNotExist());
        perform(get("/api/v1/reports/definitions"), employee).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/v1/reports/definitions")).andExpect(status().isUnauthorized());
    }

    @Test
    void aPreviewShowsTheFirstRowsAndIsNotAudited() throws Exception {
        int auditsBefore = count("select count(*) from audit_events where actor_user_id = ?", supervisor.userId());

        String body = perform(post("/api/v1/reports/preview").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("report", "TIMESHEET_SUMMARY",
                                "parameters", Map.of("from", "2026-11-01", "to", "2026-11-30",
                                        "employeeId", worker1.employeeId())))), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.report").value("TIMESHEET_SUMMARY"))
                .andExpect(jsonPath("$.columns.length()").value(19))
                .andExpect(jsonPath("$.rows.length()").value(1))
                .andExpect(jsonPath("$.rows[0][0]").value(worker1.employeeNumber()))
                .andExpect(jsonPath("$.truncated").value(false))
                .andExpect(jsonPath("$.totalRows").value(1))
                .andReturn().getResponse().getContentAsString();
        int worked = AttendanceTestClient.<Integer>read(body, "$.rows[0][6]");
        assertThat(worked).isEqualTo(577 - 30);
        assertThat(count("select count(*) from audit_events where actor_user_id = ?", supervisor.userId()))
                .isEqualTo(auditsBefore);

        preview(supervisor, "LEAVE_BALANCES", Map.of("year", 2026))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[4].key").value("entitlementDays"));
        preview(supervisor, "LEAVE_BALANCES", Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("parameters.year"));
        preview(supervisor, "TIMESHEET_SUMMARY", Map.of("from", "2026-11-01")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("parameters.to"));
        preview(employee, "TIMESHEET_SUMMARY", NOVEMBER).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/reports/preview").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void exportsAreGeneratedInTheBackgroundAndOnlyTheirOwnerDownloadsThem() throws Exception {
        String csvExport = start(supervisor, "TIMESHEET_SUMMARY", "CSV", NOVEMBER, "en")
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andExpect(jsonPath("$.parameters.from").value("2026-11-01"))
                .andExpect(jsonPath("$.parameters.language").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        UUID csvId = UUID.fromString(AttendanceTestClient.read(csvExport, "$.id"));
        UUID xlsxId = startedId(supervisor, "TIMESHEET_SUMMARY", "XLSX", NOVEMBER, "en");
        UUID pdfId = startedId(supervisor, "ATTENDANCE_SESSIONS", "PDF", NOVEMBER, "en");

        String ready = awaitDone(supervisor, csvId);
        assertThat(AttendanceTestClient.<String>read(ready, "$.status")).isEqualTo("READY");
        assertThat(AttendanceTestClient.<String>read(ready, "$.fileName"))
                .isEqualTo("fiberglass-aa_timesheets_2026-11.csv");
        assertThat(Instant.parse(AttendanceTestClient.read(ready, "$.expiresAt")))
                .isEqualTo(Instant.parse(AttendanceTestClient.read(ready, "$.createdAt")).plus(Duration.ofDays(30)));
        byte[] csv = download(supervisor, csvId)
                .andExpect(header().string("Content-Type", "text/csv;charset=UTF-8"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        byte[] direct = api.getRaw(bearer(supervisor), "/api/v1/reports/timesheets.csv?from=2026-11-01&to=2026-11-30")
                .andReturn().getResponse().getContentAsByteArray();
        // The same rows as the API's CSV, under the headers people read instead of the column keys.
        String[] lines = new String(csv, StandardCharsets.UTF_8).split("\r\n");
        String[] directLines = new String(direct, StandardCharsets.UTF_8).split("\r\n");
        assertThat(lines[0]).isEqualTo("\uFEFFEmployee ID;Name;Team;From;To;Contracted;Recorded;Credited;Breaks;"
                + "Overtime;Remaining;Missing;Working days;Days worked;Days with open issues;Missing clock-outs;"
                + "Corrections pending;Days to review;Incomplete days");
        assertThat(directLines[0]).startsWith("\uFEFFemployeeNumber;employeeName;");
        assertThat(lines).hasSameSizeAs(directLines).hasSizeGreaterThan(1);
        assertThat(Arrays.copyOfRange(lines, 1, lines.length))
                .containsExactly(Arrays.copyOfRange(directLines, 1, directLines.length));

        assertThat(AttendanceTestClient.<String>read(awaitDone(supervisor, xlsxId), "$.status")).isEqualTo("READY");
        byte[] xlsx = download(supervisor, xlsxId)
                .andExpect(header().string("Content-Type",
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .andReturn().getResponse().getContentAsByteArray();
        String sheets = unzipped(xlsx);
        assertThat(sheets).contains(worker1.employeeNumber()).contains("Recorded");

        String pdfDone = awaitDone(supervisor, pdfId);
        assertThat(AttendanceTestClient.<String>read(pdfDone, "$.status")).isEqualTo("READY");
        assertThat(AttendanceTestClient.<Integer>read(pdfDone, "$.rowCount")).isEqualTo(1);
        byte[] pdf = download(supervisor, pdfId).andExpect(header().string("Content-Type", "application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        try (PDDocument document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Employee attendance").contains("24/11/2026 06:58")
                    .contains("24/11/2026 16:35").contains("Complete").contains("Captured").doesNotContain("COMPLETE");
        }

        assertThat(count("select count(*) from audit_events where action = 'REPORT_EXPORTED' and actor_user_id = ? "
                + "and details::jsonb ->> 'format' is not null", supervisor.userId())).isEqualTo(3);
        assertThat(count("select count(*) from audit_events where action = 'REPORT_DOWNLOADED' and actor_user_id = ?",
                supervisor.userId())).isEqualTo(3);

        // Another user sees nothing of it.
        perform(get("/api/v1/reports/exports/{id}", csvId), employee).andExpect(status().isNotFound());
        download(employee, csvId).andExpect(status().isNotFound());
        perform(delete("/api/v1/reports/exports/{id}", csvId), employee).andExpect(status().isNotFound());
        perform(get("/api/v1/reports/exports"), employee).andExpect(jsonPath("$.totalItems").value(0));

        perform(get("/api/v1/reports/exports"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items[0].id").value(pdfId.toString()));

        perform(delete("/api/v1/reports/exports/{id}", csvId), supervisor).andExpect(status().isNoContent());
        assertThat(Files.exists(storage.file(csvId, ReportFormat.CSV))).isFalse();
        perform(get("/api/v1/reports/exports/{id}", csvId), supervisor).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/reports/exports")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/reports/exports/{id}/file", xlsxId)).andExpect(status().isUnauthorized());
    }

    @Test
    void theFileIsInTheRequestedLanguageElseTheSavedOneElseTheCompanyDefault() throws Exception {
        // The dashboard sends the language it shows: everything in the file is Albanian, except people's data.
        String started = start(supervisor, "TIMESHEET_SUMMARY", "XLSX", NOVEMBER, "sq")
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.parameters.language").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        UUID albanian = UUID.fromString(AttendanceTestClient.read(started, "$.id"));
        String done = awaitDone(supervisor, albanian);
        assertThat(AttendanceTestClient.<String>read(done, "$.fileName"))
                .isEqualTo("fiberglass-aa_permbledhje-e-oreve_2026-11.xlsx");
        String workbook = decoded(unzipped(download(supervisor, albanian)
                .andExpect(header().string("Content-Disposition",
                        containsString("fiberglass-aa_permbledhje-e-oreve_2026-11.xlsx")))
                .andReturn().getResponse().getContentAsByteArray()));
        assertThat(workbook).contains("name=\"Përmbledhje e orëve\"", "Nr. i punonjësit", "Të regjistruara",
                "Sipas kontratës", worker1.employeeNumber()).doesNotContain("Recorded", "workedMinutes");

        // Anything but en, de or sq (lower case) is refused before anything is queued.
        for (String language : new String[] {"fr", "SQ", ""}) {
            start(supervisor, "TIMESHEET_SUMMARY", "XLSX", NOVEMBER, language)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("language"))
                    .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_FORMAT"));
        }
        assertThat(count("select count(*) from report_exports where user_id = ?", supervisor.userId())).isEqualTo(1);

        // Without one: the company's default language while the user saved none ...
        assertThat(jdbc.queryForObject("select default_language from company_settings", String.class))
                .isEqualTo("de");
        assertThat(count("select count(*) from user_preferences where user_id = ?", supervisor.userId())).isZero();
        UUID german = startedId(supervisor, "ATTENDANCE_SESSIONS", "CSV", NOVEMBER);
        assertThat(AttendanceTestClient.<String>read(awaitDone(supervisor, german), "$.fileName"))
                .isEqualTo("fiberglass-aa_anwesenheit_2026-11.csv");
        String[] germanLines = downloadedText(supervisor, german).split("\r\n");
        assertThat(germanLines[0]).startsWith("\uFEFFPersonalnummer;Name;Team;Datum;Zeitzone;Beginn;Ende;Status;"
                + "Erfasst;Pausen;Baustelle;Hinweise;Standort Beginn;");
        assertThat(germanLines[1]).contains(";2026-11-24 06:58;2026-11-24 16:35;Vollständig;547;30;")
                .doesNotContain("COMPLETE", "CAPTURED");

        // ... then the language they saved.
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'sq')", supervisor.userId());
        UUID saved = startedId(supervisor, "ATTENDANCE_SESSIONS", "CSV", NOVEMBER);
        assertThat(AttendanceTestClient.<String>read(awaitDone(supervisor, saved), "$.fileName"))
                .isEqualTo("fiberglass-aa_prania-e-punonjesve_2026-11.csv");
        String[] savedLines = downloadedText(supervisor, saved).split("\r\n");
        assertThat(savedLines[0]).startsWith("\uFEFFNr. i punonjësit;Emri;Ekipi;Data;Zona kohore;Fillimi;Mbarimi;");
        assertThat(savedLines[1]).contains(";E plotë;547;30;").contains(";U regjistrua;");

        // An explicit language still wins over the saved one.
        UUID english = startedId(supervisor, "ATTENDANCE_SESSIONS", "CSV", NOVEMBER, "en");
        assertThat(AttendanceTestClient.<String>read(awaitDone(supervisor, english), "$.fileName"))
                .isEqualTo("fiberglass-aa_attendance_2026-11.csv");
        assertThat(downloadedText(supervisor, english)).contains(";Complete;").contains(";Captured;");
    }

    @Test
    void anExportIsCheckedWhenStartedAndAgainWhenGenerated() throws Exception {
        start(employee, "TIMESHEET_SUMMARY", "CSV", NOVEMBER).andExpect(status().isForbidden());
        start(supervisor, "ATTENDANCE_SESSIONS", "CSV", Map.of("from", "2026-01-01", "to", "2026-12-31"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_LARGE"));
        perform(post("/api/v1/reports/exports").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("report", "TIMESHEET_SUMMARY", "parameters", NOVEMBER))),
                supervisor).andExpect(status().isBadRequest());
        assertThat(count("select count(*) from report_exports where user_id in (?, ?)", employee.userId(),
                supervisor.userId())).isZero();

        // The owner lost the access the export needs before it ran: it fails, and has no file.
        Instant now = clock.instant();
        ReportExport queued = exports.saveAndFlush(new ReportExport(employee.userId(), ReportKey.TIMESHEET_SUMMARY,
                ReportFormat.CSV, json.writeValueAsString(NOVEMBER), now, now.plus(Duration.ofDays(30))));
        worker.run(queued.getId());
        ReportExport failed = exports.findById(queued.getId()).orElseThrow();
        assertThat(failed.getStatus()).isEqualTo(ReportExportStatus.FAILED);
        assertThat(failed.getFailureCode()).isEqualTo(ErrorCode.FORBIDDEN);
        perform(get("/api/v1/reports/exports/{id}", queued.getId()), employee)
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureCode").value("FORBIDDEN"))
                .andExpect(jsonPath("$.fileName").doesNotExist());
        download(employee, queued.getId()).andExpect(status().isNotFound());

        // A disabled owner fails the same way; a second run of a finished export does nothing.
        ReportExport ofDisabled = exports.saveAndFlush(new ReportExport(supervisor.userId(),
                ReportKey.TIMESHEET_SUMMARY, ReportFormat.CSV, json.writeValueAsString(NOVEMBER), now,
                now.plus(Duration.ofDays(30))));
        jdbc.update("update users set status = 'DISABLED' where id = ?", supervisor.userId());
        worker.run(ofDisabled.getId());
        worker.run(ofDisabled.getId());
        assertThat(exports.findById(ofDisabled.getId()).orElseThrow().getFailureCode()).isEqualTo(ErrorCode.FORBIDDEN);
    }

    @Test
    void filesAreDeletedWhenTheyExpire() throws Exception {
        UUID id = startedId(supervisor, "LEAVE_REQUESTS", "XLSX", Map.of(), "en");
        String done = awaitDone(supervisor, id);
        assertThat(AttendanceTestClient.<String>read(done, "$.status")).isEqualTo("READY");
        assertThat(AttendanceTestClient.<String>read(done, "$.fileName")).isEqualTo("fiberglass-aa_leave-requests.xlsx");
        assertThat(Files.exists(storage.file(id, ReportFormat.XLSX))).isTrue();

        worker.deleteExpired(Instant.parse(AttendanceTestClient.read(done, "$.expiresAt")).plusSeconds(1));
        assertThat(Files.exists(storage.file(id, ReportFormat.XLSX))).isFalse();
        perform(get("/api/v1/reports/exports/{id}", id), supervisor).andExpect(jsonPath("$.status").value("EXPIRED"));
        download(supervisor, id).andExpect(status().isNotFound());
    }

    @Test
    void aQueuedOrRunningExportCanBeCancelledAndTheHistoryFiltered() throws Exception {
        Instant now = clock.instant();
        ReportExport queued = exports.saveAndFlush(new ReportExport(supervisor.userId(), ReportKey.TIMESHEET_SUMMARY,
                ReportFormat.CSV, json.writeValueAsString(NOVEMBER), now, now.plus(Duration.ofDays(30))));
        perform(post("/api/v1/reports/exports/{id}/cancel", queued.getId()), employee).andExpect(status().isNotFound());
        perform(post("/api/v1/reports/exports/{id}/cancel", queued.getId()), supervisor)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.completedAt").exists());
        worker.run(queued.getId());
        assertThat(exports.findById(queued.getId()).orElseThrow().getStatus()).isEqualTo(ReportExportStatus.CANCELLED);
        perform(post("/api/v1/reports/exports/{id}/cancel", queued.getId()), supervisor)
                .andExpect(status().isConflict());
        download(supervisor, queued.getId()).andExpect(status().isNotFound());
        assertThat(count("select count(*) from audit_events where action = 'REPORT_EXPORT_CANCELLED' "
                + "and actor_user_id = ?", supervisor.userId())).isEqualTo(1);

        // A running export: cancelling makes its next progress update fail, which stops the worker.
        ReportExport running = exports.saveAndFlush(new ReportExport(supervisor.userId(), ReportKey.TIMESHEET_SUMMARY,
                ReportFormat.CSV, json.writeValueAsString(NOVEMBER), now, now.plus(Duration.ofDays(30))));
        transactions.executeWithoutResult(tx -> exports.claim(running.getId(), now));
        assertThat(transactions.<Integer>execute(tx -> exports.progress(running.getId(), 100, 912L))).isEqualTo(1);
        perform(get("/api/v1/reports/exports/{id}", running.getId()), supervisor)
                .andExpect(jsonPath("$.status").value("RUNNING"))
                .andExpect(jsonPath("$.rowsWritten").value(100))
                .andExpect(jsonPath("$.expectedRows").value(912));
        perform(post("/api/v1/reports/exports/{id}/cancel", running.getId()), supervisor)
                .andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(transactions.<Integer>execute(tx -> exports.progress(running.getId(), 200, 912L))).isZero();
        assertThat(transactions.<Integer>execute(tx -> exports.complete(running.getId(), "x.csv", 1, 1, now))).isZero();

        UUID done = startedId(supervisor, "LEAVE_REQUESTS", "CSV", Map.of());
        String ready = awaitDone(supervisor, done);
        assertThat(AttendanceTestClient.<Integer>read(ready, "$.rowsWritten"))
                .isEqualTo(AttendanceTestClient.<Integer>read(ready, "$.rowCount"));
        perform(get("/api/v1/reports/exports?report=LEAVE_REQUESTS"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(done.toString()));
        String fileName = AttendanceTestClient.read(ready, "$.fileName");
        perform(get("/api/v1/reports/exports?search=" + fileName.replace("fiberglass-aa_", "").substring(0, 5).toUpperCase()), supervisor)
                .andExpect(jsonPath("$.items[0].id").value(done.toString()));
        perform(get("/api/v1/reports/exports?search=no-such-file"), supervisor)
                .andExpect(jsonPath("$.totalItems").value(0));
    }

    private UUID startedId(Account account, String report, String format, Map<String, Object> parameters)
            throws Exception {
        return startedId(account, report, format, parameters, null);
    }

    private UUID startedId(Account account, String report, String format, Map<String, Object> parameters,
                           @Nullable String language) throws Exception {
        String body = start(account, report, format, parameters, language).andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(AttendanceTestClient.read(body, "$.id"));
    }

    private ResultActions start(Account account, String report, String format, Map<String, Object> parameters)
            throws Exception {
        return start(account, report, format, parameters, null);
    }

    /** Starts an export; {@code language} is sent only when given, as the dashboard sends its current one. */
    private ResultActions start(Account account, String report, String format, Map<String, Object> parameters,
                                @Nullable String language) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("report", report);
        body.put("format", format);
        body.put("parameters", parameters);
        if (language != null) {
            body.put("language", language);
        }
        return perform(post("/api/v1/reports/exports").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)), account);
    }

    private String downloadedText(Account account, UUID exportId) throws Exception {
        return download(account, exportId).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
    }

    private ResultActions preview(Account account, String report, Map<String, Object> parameters) throws Exception {
        return perform(post("/api/v1/reports/preview").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("report", report, "parameters", parameters))), account);
    }

    /** Polls the export until the background run has finished (the first PDF of a JVM looks up system fonts). */
    private String awaitDone(Account account, UUID exportId) throws Exception {
        for (int attempt = 0; attempt < 600; attempt++) {
            String body = perform(get("/api/v1/reports/exports/{id}", exportId), account)
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            String state = AttendanceTestClient.read(body, "$.status");
            if (!state.equals("QUEUED") && !state.equals("RUNNING")) {
                return body;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Export " + exportId + " did not finish");
    }

    private ResultActions download(Account account, UUID exportId) throws Exception {
        return perform(get("/api/v1/reports/exports/{id}/file", exportId), account);
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header("Authorization", bearer(account)));
    }

    private String bearer(Account account) {
        if (account == supervisor) {
            return api.bearer(account, "SUPERVISOR", "EMPLOYEE");
        }
        return api.bearer(account, "EMPLOYEE");
    }

    /** XML text with character references ({@code &#xeb;}) read as the characters they stand for. */
    private static String decoded(String xml) {
        return Pattern.compile("&#x([0-9a-fA-F]+);").matcher(xml)
                .replaceAll(reference -> Character.toString(Integer.parseInt(reference.group(1), 16)));
    }

    /** The XML parts of a workbook, read through the zip's central directory as spreadsheet programs do. */
    private static String unzipped(byte[] zip) throws Exception {
        Path file = Files.createTempFile("report-export-test", ".xlsx");
        try {
            Files.write(file, zip);
            StringBuilder all = new StringBuilder();
            try (ZipFile workbook = new ZipFile(file.toFile())) {
                for (ZipEntry entry : Collections.list(workbook.entries())) {
                    if (entry.getName().endsWith(".xml")) {
                        try (InputStream in = workbook.getInputStream(entry)) {
                            all.append(new String(in.readAllBytes(), StandardCharsets.UTF_8));
                        }
                    }
                }
            }
            return all.toString();
        } finally {
            Files.delete(file);
        }
    }
}
