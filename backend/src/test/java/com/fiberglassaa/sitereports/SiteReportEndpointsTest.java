package com.fiberglassaa.sitereports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class SiteReportEndpointsTest extends AttendanceIntegrationTestBase {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 26);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    UUID project;
    UUID site;
    UUID otherSite;
    Account writer;
    Account outsider;
    Account admin;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T17:00");
        project = data.project(TestData.unique("FTTH"), "ACTIVE");
        site = data.jobSite(project, TestData.unique("Lot"), true);
        UUID otherProject = data.project(TestData.unique("FTTH"), "ACTIVE");
        otherSite = data.jobSite(otherProject, TestData.unique("Lot"), true);
        writer = data.account("SUPERVISOR", "EMPLOYEE");
        data.assignment(writer.employeeId(), project, null, LocalDate.of(2026, 1, 1), null);
        outsider = data.account("SUPERVISOR", "EMPLOYEE");
        data.assignment(outsider.employeeId(), otherProject, null, LocalDate.of(2026, 1, 1), null);
        admin = data.account("ADMIN", "EMPLOYEE");
    }

    @Test
    void endpointsNeedATokenAndThePermission() throws Exception {
        mvc.perform(get("/api/v1/me/site-reports")).andExpect(status().isUnauthorized());
        Account employee = data.account("EMPLOYEE");
        mvc.perform(get("/api/v1/me/site-reports").header(HttpHeaders.AUTHORIZATION, api.employee(employee)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/site-reports").header(HttpHeaders.AUTHORIZATION, api.employee(employee)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/site-reports").header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(status().isOk());
    }

    @Test
    void writersReportOnlyOnTheirJobSitesAndEachDayHasOneReport() throws Exception {
        create(writer, otherSite, TODAY).andExpect(status().isForbidden());
        create(writer, site, TODAY.plusDays(1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("date"));
        create(writer, site, TODAY.minusDays(8)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("date"));
        create(writer, UUID.randomUUID(), TODAY).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("jobSiteId"));

        String created = create(writer, site, TODAY).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.date").value("2026-11-26"))
                .andExpect(jsonPath("$.author.id").value(writer.employeeId().toString()))
                .andExpect(jsonPath("$.project.id").value(project.toString()))
                .andExpect(jsonPath("$.quantities").isEmpty())
                .andReturn().getResponse().getContentAsString();
        String id = json.readTree(created).get("id").asString();
        create(writer, site, TODAY).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        String weekAgo = id(create(writer, site, TODAY.minusDays(7)).andExpect(status().isCreated()));

        mvc.perform(get("/api/v1/me/site-reports").header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(jsonPath("$.items[*].id").value(contains(id, weekAgo)));
        mvc.perform(get("/api/v1/me/site-reports/{id}", id).header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/site-reports").header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(id))));
    }

    @Test
    void theCrewAndTheirHoursComeFromAttendance() throws Exception {
        Account early = worker(site);
        Account late = worker(site);
        UUID nextLot = data.jobSite(project, TestData.unique("Lot"), true);
        Account elsewhere = worker(nextLot);
        api.sync(early, located(AttendanceEventType.WORK_START, "2026-11-26T07:00", site),
                event(AttendanceEventType.BREAK_START, "2026-11-26T12:00"),
                event(AttendanceEventType.BREAK_END, "2026-11-26T12:30"),
                located(AttendanceEventType.WORK_STOP, "2026-11-26T15:30"));
        api.sync(late, located(AttendanceEventType.WORK_START, "2026-11-26T08:00", site));
        api.sync(elsewhere, located(AttendanceEventType.WORK_START, "2026-11-26T07:30", nextLot));

        String id = id(create(writer, site, TODAY).andExpect(status().isCreated())
                .andExpect(jsonPath("$.crew[*].employee.id").value(contains(early.employeeId().toString(),
                        late.employeeId().toString())))
                .andExpect(jsonPath("$.crew[0].firstStartAt").value("2026-11-26T06:00:00Z"))
                .andExpect(jsonPath("$.crew[0].lastEndAt").value("2026-11-26T14:30:00Z"))
                .andExpect(jsonPath("$.crew[0].workedMinutes").value(480))
                .andExpect(jsonPath("$.crew[0].working").value(false))
                .andExpect(jsonPath("$.crew[1].lastEndAt").doesNotExist())
                .andExpect(jsonPath("$.crew[1].workedMinutes").value(540))
                .andExpect(jsonPath("$.crew[1].working").value(true))
                .andExpect(jsonPath("$.crewWorkedMinutes").value(1020)));

        mvc.perform(get("/api/v1/site-reports/coverage").param("from", "2026-11-24").param("to", "2026-11-26")
                        .param("projectId", project.toString()).header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.jobSite.id == '%s')].days[0].crewCount".formatted(site)).value(0))
                .andExpect(jsonPath("$.items[?(@.jobSite.id == '%s')].days[2].crewCount".formatted(site)).value(2))
                .andExpect(jsonPath("$.items[?(@.jobSite.id == '%s')].days[2].reportId".formatted(site)).value(id))
                .andExpect(jsonPath("$.items[?(@.jobSite.id == '%s')].days[2].status".formatted(site)).value("DRAFT"))
                .andExpect(jsonPath("$.items[*].jobSite.id").value(not(hasItem(otherSite.toString()))));
        mvc.perform(get("/api/v1/site-reports/coverage").param("from", "2026-10-01").param("to", "2026-11-26")
                        .header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("to"));
        mvc.perform(get("/api/v1/site-reports").param("projectId", project.toString())
                        .header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(jsonPath("$.items[0].crewCount").value(2))
                .andExpect(jsonPath("$.items[0].crewWorkedMinutes").value(1020));
    }

    @Test
    void aDraftIsWrittenSubmittedAndReopened() throws Exception {
        JsonNode report = json.readTree(create(writer, site, TODAY).andReturn().getResponse().getContentAsString());
        String id = report.get("id").asString();
        long version = report.get("version").asLong();

        Map<String, Object> draft = draft(version);
        draft.put("quantities", List.of(Map.of("activity", "Trench dug", "quantity", 0, "unit", "METER")));
        update(id, draft).andExpect(status().isBadRequest());
        draft.put("quantities", List.of(Map.of("activity", "Trench dug", "quantity", 1.234, "unit", "METER")));
        update(id, draft).andExpect(status().isBadRequest());

        String saved = update(id, draft(version)).andExpect(status().isOk())
                .andExpect(jsonPath("$.workPerformed").value("Trench dug and secured.\nDucts laid."))
                .andExpect(jsonPath("$.quantities[0].activity").value("Trench dug"))
                .andExpect(jsonPath("$.quantities[0].quantity").value(85.5))
                .andExpect(jsonPath("$.quantities[1].unit").value("PIECE"))
                .andExpect(jsonPath("$.weather.condition").value("RAIN"))
                .andExpect(jsonPath("$.notes").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        long saved1 = json.readTree(saved).get("version").asLong();
        update(id, draft(version)).andExpect(status().isConflict());

        String empty = id(create(writer, site, TODAY.minusDays(1)));
        mvc.perform(post("/api/v1/me/site-reports/{id}/submit", empty).header(HttpHeaders.AUTHORIZATION, token(writer))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field").value(containsInAnyOrder("workPerformed",
                        "weather.condition")))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("REQUIRED"));

        String submitted = submit(id, saved1).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.submittedBy.id").value(writer.employeeId().toString()))
                .andExpect(jsonPath("$.submittedAt").value("2026-11-26T16:00:00Z"))
                .andReturn().getResponse().getContentAsString();
        long submittedVersion = json.readTree(submitted).get("version").asLong();
        update(id, draft(submittedVersion)).andExpect(status().isConflict());
        submit(id, submittedVersion).andExpect(status().isConflict());
        assertThat(count("select count(*) from audit_events where action = 'SITE_REPORT_SUBMITTED' and entity_id = ?",
                UUID.fromString(id))).isEqualTo(1);

        mvc.perform(get("/api/v1/site-reports").param("projectId", project.toString()).param("hasObstructions", "true")
                        .header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(jsonPath("$.items[*].id").value(contains(id)))
                .andExpect(jsonPath("$.items[0].hasObstructions").value(true))
                .andExpect(jsonPath("$.items[0].hasIncidents").value(false));
        mvc.perform(get("/api/v1/site-reports").param("projectId", project.toString()).param("q", "GAS LINE")
                        .header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(jsonPath("$.items[*].id").value(contains(id)));
        mvc.perform(get("/api/v1/site-reports").param("projectId", project.toString()).param("status", "DRAFT")
                        .param("sort", "date,asc").header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(jsonPath("$.items[*].id").value(contains(empty)));
        mvc.perform(get("/api/v1/site-reports").param("sort", "author").header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(status().isBadRequest());

        reopen(writer, id, submittedVersion).andExpect(status().isForbidden());
        reopen(admin, id, submittedVersion - 1).andExpect(status().isConflict());
        reopen(admin, id, submittedVersion).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.reopenedBy.id").value(admin.employeeId().toString()))
                .andExpect(jsonPath("$.reopenedAt").exists());
        assertThat(count("select count(*) from audit_events where action = 'SITE_REPORT_REOPENED' and entity_id = ?",
                UUID.fromString(id))).isEqualTo(1);
        assertThat(count("select count(*) from notifications where employee_id = ?", writer.employeeId()))
                .isZero();
    }

    @Test
    void photosAreStoredUprightWithoutMetadataAndLimited() throws Exception {
        String id = id(create(writer, site, TODAY));
        byte[] original = SitePhotoImagesTest.withExif(SitePhotoImagesTest.jpeg(
                new BufferedImage(300, 100, BufferedImage.TYPE_INT_RGB)), 6, ByteOrder.BIG_ENDIAN);

        String uploaded = upload(id, new MockMultipartFile("file", "IMG_0001.jpg", "image/jpeg", original),
                " Trench at no. 120 ")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.contentType").value("image/jpeg"))
                .andExpect(jsonPath("$.caption").value("Trench at no. 120"))
                .andExpect(jsonPath("$.uploadedBy.id").value(writer.employeeId().toString()))
                .andReturn().getResponse().getContentAsString();
        String photoId = json.readTree(uploaded).get("id").asString();
        assertThat(jdbc.queryForObject("select storage_key from site_report_photos where id = ?", String.class,
                UUID.fromString(photoId))).startsWith("site-photos/");

        byte[] stored = mvc.perform(get("/api/v1/me/site-reports/{id}/photos/{photoId}/content", id, photoId)
                        .header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(stored, StandardCharsets.ISO_8859_1)).doesNotContain("Exif").doesNotContain("GPS");
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(stored));
        assertThat(image.getWidth()).isEqualTo(100);
        assertThat(image.getHeight()).isEqualTo(300);

        mvc.perform(get("/api/v1/site-reports/{id}/photos/{photoId}/content", id, photoId)
                        .header(HttpHeaders.AUTHORIZATION, token(admin)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/me/site-reports/{id}/photos/{photoId}/content", id, photoId)
                        .header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isNotFound());
        upload(id, new MockMultipartFile("file", "plan.pdf", "application/pdf",
                "%PDF-1.7\n%%EOF\n".getBytes(StandardCharsets.US_ASCII)), null)
                .andExpect(status().isUnsupportedMediaType());

        // With the first upload the report is full.
        for (int i = 1; i < MySiteReportService.MAX_PHOTOS; i++) {
            jdbc.update("""
                    insert into site_report_photos (report_id, content_type, size_bytes, sha256, storage_key,
                                                    uploaded_by_employee_id, uploaded_at)
                    values (?, 'image/jpeg', 10, 'x', ?, ?, now())""",
                    UUID.fromString(id), "site-photos/00/" + UUID.randomUUID(), writer.employeeId());
        }
        upload(id, new MockMultipartFile("file", "IMG_0002.jpg", "image/jpeg", original), null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("photos"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("TOO_MANY"));
        mvc.perform(delete("/api/v1/me/site-reports/{id}/photos/{photoId}", id, photoId)
                        .header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(status().isNoContent());
        upload(id, new MockMultipartFile("file", "IMG_0002.jpg", "image/jpeg", original), null)
                .andExpect(status().isCreated());
    }

    @Test
    void activitySuggestionsComeFromTheJobSitesProject() throws Exception {
        JsonNode first = json.readTree(create(writer, site, TODAY.minusDays(1)).andReturn().getResponse()
                .getContentAsString());
        Map<String, Object> one = draft(first.get("version").asLong());
        update(first.get("id").asString(), one).andExpect(status().isOk());
        UUID secondSite = data.jobSite(project, TestData.unique("Lot"), true);
        JsonNode second = json.readTree(create(writer, secondSite, TODAY).andReturn().getResponse()
                .getContentAsString());
        Map<String, Object> two = draft(second.get("version").asLong());
        two.put("quantities", List.of(Map.of("activity", "trench dug ", "quantity", 10, "unit", "METER")));
        clock.advance(Duration.ofMinutes(5));
        update(second.get("id").asString(), two).andExpect(status().isOk());

        mvc.perform(get("/api/v1/me/site-reports/activity-suggestions").param("jobSiteId", site.toString())
                        .header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").value(contains("trench dug", "House connections spliced")));
        mvc.perform(get("/api/v1/me/site-reports/activity-suggestions").param("jobSiteId", otherSite.toString())
                        .header(HttpHeaders.AUTHORIZATION, token(writer)))
                .andExpect(status().isNotFound());
    }

    /**
     * Every optional filter of both lists, alone and together, against PostgreSQL: a bound date must not leave the
     * "parameter is null" check without a type.
     */
    @Test
    void bothListsFilterByDatesAndTheOtherOptionalFilters() throws Exception {
        UUID nextLot = data.jobSite(project, TestData.unique("Lot"), true);
        JsonNode first = json.readTree(create(writer, site, TODAY.minusDays(3)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        String r3 = first.get("id").asString();
        String saved = update(r3, draft(first.get("version").asLong())).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        submit(r3, json.readTree(saved).get("version").asLong()).andExpect(status().isOk());
        JsonNode second = json.readTree(create(writer, nextLot, TODAY.minusDays(2)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        String r2 = second.get("id").asString();
        Map<String, Object> incident = new LinkedHashMap<>();
        incident.put("quantities", List.of());
        incident.put("incidents", "Small cut on a hand; first-aid book entry.");
        incident.put("version", second.get("version").asLong());
        update(r2, incident).andExpect(status().isOk());
        String r1 = id(create(writer, site, TODAY.minusDays(1)).andExpect(status().isCreated()));
        String r0 = id(create(writer, site, TODAY).andExpect(status().isCreated()));

        // Dashboard: SUBMITTED r3 (site, obstructions), DRAFT r2 (next lot, incidents), DRAFT r1 and r0 (site).
        dashboardList(Map.of("from", "2026-11-24", "to", "2026-11-25")).andExpect(ids(r1, r2));
        dashboardList(Map.of("from", "2026-11-25")).andExpect(ids(r0, r1));
        dashboardList(Map.of("to", "2026-11-24")).andExpect(ids(r2, r3));
        dashboardList(Map.of("from", "2026-11-23", "to", "2026-11-23", "status", "DRAFT")).andExpect(ids());
        dashboardList(Map.of("jobSiteId", nextLot.toString(), "from", "2026-11-24", "to", "2026-11-24"))
                .andExpect(ids(r2));
        dashboardList(Map.of("hasIncidents", "true", "from", "2026-11-19")).andExpect(ids(r2));
        dashboardList(Map.of("hasObstructions", "false", "to", "2026-11-25")).andExpect(ids(r1, r2));
        Map<String, String> all = new LinkedHashMap<>();
        all.put("jobSiteId", site.toString());
        all.put("from", "2026-11-23");
        all.put("to", "2026-11-26");
        all.put("status", "SUBMITTED");
        all.put("hasObstructions", "true");
        all.put("hasIncidents", "false");
        all.put("q", "gas line");
        dashboardList(all).andExpect(ids(r3));

        // App: the reports of my job sites, newest day first.
        myList(Map.of("from", "2026-11-24", "to", "2026-11-25")).andExpect(ids(r1, r2));
        myList(Map.of("jobSiteId", site.toString(), "from", "2026-11-23", "to", "2026-11-25")).andExpect(ids(r1, r3));
        myList(Map.of("from", "2026-11-26")).andExpect(ids(r0));
        myList(Map.of("to", "2026-11-23")).andExpect(ids(r3));
    }

    private ResultActions dashboardList(Map<String, String> filters) throws Exception {
        var request = get("/api/v1/site-reports").param("projectId", project.toString());
        filters.forEach(request::param);
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token(admin))).andExpect(status().isOk());
    }

    private ResultActions myList(Map<String, String> filters) throws Exception {
        var request = get("/api/v1/me/site-reports");
        filters.forEach(request::param);
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token(writer))).andExpect(status().isOk());
    }

    /** The listed report IDs, in this order. */
    private static org.springframework.test.web.servlet.ResultMatcher ids(String... ids) {
        return ids.length == 0 ? jsonPath("$.items").isEmpty() : jsonPath("$.items[*].id").value(contains(ids));
    }

    private Account worker(UUID jobSite) {
        Account account = data.account("EMPLOYEE");
        data.assignment(account.employeeId(), project, jobSite, LocalDate.of(2026, 1, 1), null);
        return account;
    }

    private ResultActions create(Account account, UUID jobSite, LocalDate date) throws Exception {
        return mvc.perform(post("/api/v1/me/site-reports").header(HttpHeaders.AUTHORIZATION, token(account))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("jobSiteId", jobSite, "date", date.toString()))));
    }

    private ResultActions update(String id, Map<String, Object> body) throws Exception {
        return mvc.perform(put("/api/v1/me/site-reports/{id}", id).header(HttpHeaders.AUTHORIZATION, token(writer))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private ResultActions submit(String id, long version) throws Exception {
        return mvc.perform(post("/api/v1/me/site-reports/{id}/submit", id)
                .header(HttpHeaders.AUTHORIZATION, token(writer))
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":" + version + "}"));
    }

    private ResultActions reopen(Account account, String id, long version) throws Exception {
        return mvc.perform(post("/api/v1/site-reports/{id}/reopen", id).header(HttpHeaders.AUTHORIZATION,
                        token(account))
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":" + version + "}"));
    }

    private ResultActions upload(String id, MockMultipartFile file, String caption) throws Exception {
        var request = multipart("/api/v1/me/site-reports/{id}/photos", id).file(file);
        if (caption != null) {
            request.param("caption", caption);
        }
        return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token(writer)));
    }

    private static Map<String, Object> draft(long version) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("weather", Map.of("condition", "RAIN", "temperatureC", 6));
        body.put("workPerformed", "  Trench dug and secured.\r\nDucts laid.  ");
        body.put("quantities", List.of(Map.of("activity", " Trench dug ", "quantity", 85.5, "unit", "METER"),
                Map.of("activity", "House connections spliced", "quantity", 6, "unit", "PIECE")));
        body.put("obstructions", "Unmarked gas line at no. 120; digging stopped for two hours.");
        body.put("notes", "   ");
        body.put("version", version);
        return body;
    }

    private String id(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asString();
    }

    /** A token with the account's own roles: the admin manages, everyone else here is a supervisor. */
    @Test
    void aReportWithObstructionsAlertsItsReadersAndExportsAsPdf() throws Exception {
        JsonNode report = json.readTree(create(writer, site, TODAY).andReturn().getResponse().getContentAsString());
        String id = report.get("id").asString();
        long saved = json.readTree(update(id, draft(report.get("version").asLong())).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("version").asLong();
        byte[] photo = SitePhotoImagesTest.jpeg(new BufferedImage(400, 300, BufferedImage.TYPE_INT_RGB));
        upload(id, new MockMultipartFile("file", "IMG_0001.jpg", "image/jpeg", photo), "Gas line at no. 120")
                .andExpect(status().isCreated());
        long submitted = json.readTree(submit(id, saved).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("version").asLong();

        Map<String, Object> alert = jdbc.queryForMap("""
                select id, type, category, global_permission, employee_id, cast(params as text) as params, target_date
                from admin_alerts where target_type = 'SITE_REPORT' and target_id = ? and resolved_at is null""",
                UUID.fromString(id));
        assertThat(alert.get("type")).isEqualTo("SITE_REPORT_ISSUES");
        assertThat(alert.get("category")).isEqualTo("COMPLIANCE");
        assertThat(alert.get("global_permission")).isEqualTo("SITEREPORTS_READ");
        assertThat(alert.get("employee_id")).isNull();
        assertThat(alert.get("target_date").toString()).isEqualTo("2026-11-26");
        assertThat((String) alert.get("params")).contains("\"obstructions\": \"true\"")
                .contains("\"incidents\": \"false\"").doesNotContain("gas");
        UUID alertId = (UUID) alert.get("id");
        mvc.perform(post("/api/v1/alerts/{id}/read", alertId).header(HttpHeaders.AUTHORIZATION, token(outsider)))
                .andExpect(status().isNoContent());
        Account employee = data.account("EMPLOYEE");
        mvc.perform(post("/api/v1/alerts/{id}/read", alertId)
                        .header(HttpHeaders.AUTHORIZATION, api.employee(employee)))
                .andExpect(status().isNotFound());

        byte[] pdf = mvc.perform(get("/api/v1/site-reports/{id}/pdf", id).header(HttpHeaders.AUTHORIZATION,
                        token(admin)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn().getResponse().getContentAsByteArray();
        try (PDDocument document = Loader.loadPDF(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertThat(text).contains("Daily site report").contains("Unmarked gas line at no. 120")
                    .contains("Trench dug").contains("Gas line at no. 120").contains("2026-11-26");
            boolean thumbnail = false;
            for (PDPage page : document.getPages()) {
                thumbnail |= page.getResources().getXObjectNames().iterator().hasNext();
            }
            assertThat(thumbnail).as("the photo is drawn").isTrue();
        }
        assertThat(count("""
                select count(*) from audit_events where action = 'SITE_REPORT_EXPORTED' and entity_id = ?""",
                UUID.fromString(id))).isEqualTo(1);
        mvc.perform(get("/api/v1/site-reports/{id}/pdf", id).header(HttpHeaders.AUTHORIZATION,
                        api.employee(employee)))
                .andExpect(status().isForbidden());

        // Reopened, the report is a draft again and its alert closes until it is submitted again.
        reopen(admin, id, submitted).andExpect(status().isOk());
        assertThat(count("""
                select count(*) from admin_alerts
                where target_type = 'SITE_REPORT' and target_id = ? and resolved_at is null""",
                UUID.fromString(id))).isZero();
    }

    @Test
    void aReportWithoutProblemsRaisesNoAlert() throws Exception {
        JsonNode report = json.readTree(create(writer, site, TODAY).andReturn().getResponse().getContentAsString());
        String id = report.get("id").asString();
        Map<String, Object> body = draft(report.get("version").asLong());
        body.remove("obstructions");
        long saved = json.readTree(update(id, body).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("version").asLong();
        submit(id, saved).andExpect(status().isOk());
        assertThat(count("select count(*) from admin_alerts where target_id = ?", UUID.fromString(id))).isZero();
    }

    private String token(Account account) {
        return account.equals(admin) ? api.bearer(account, "ADMIN", "EMPLOYEE")
                : api.bearer(account, "SUPERVISOR", "EMPLOYEE");
    }
}
