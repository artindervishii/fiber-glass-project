package com.fiberglassaa.sitereports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

/** Database guarantees for site reports: one report per job site and day under concurrency, and the constraints. */
class SiteReportConstraintsTest extends AttendanceIntegrationTestBase {

    private static final int THREADS = 6;
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 26);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    UUID project;
    UUID site;
    Account writer;

    @BeforeEach
    void setUp() {
        clock.setBerlin("2026-11-26T17:00");
        project = data.project(TestData.unique("FTTH"), "ACTIVE");
        site = data.jobSite(project, TestData.unique("Lot"), true);
        writer = data.account("SUPERVISOR", "EMPLOYEE");
        data.assignment(writer.employeeId(), project, null, LocalDate.of(2026, 1, 1), null);
    }

    @Test
    void concurrentCreatesForOneJobSiteAndDayGiveOneReport() throws Exception {
        String token = api.bearer(writer, "SUPERVISOR", "EMPLOYEE");
        String body = json.writeValueAsString(Map.of("jobSiteId", site.toString(), "date", TODAY.toString()));

        List<MockHttpServletResponse> responses = concurrently(IntStream.range(0, THREADS)
                .mapToObj(i -> (Callable<MockHttpServletResponse>) () -> mvc.perform(post("/api/v1/me/site-reports")
                                .header(HttpHeaders.AUTHORIZATION, token)
                                .contentType(MediaType.APPLICATION_JSON).content(body))
                        .andReturn().getResponse())
                .toList());

        assertThat(responses).extracting(MockHttpServletResponse::getStatus).containsOnly(200, 201)
                .filteredOn(status -> status == 201).hasSize(1);
        List<String> ids = new ArrayList<>();
        for (MockHttpServletResponse response : responses) {
            ids.add(json.readTree(response.getContentAsString()).get("id").asString());
        }
        assertThat(ids).containsOnly(ids.getFirst());
        assertThat(count("select count(*) from site_reports where job_site_id = ?", site)).isEqualTo(1);
        assertThat(count("select count(*) from audit_events where action = 'SITE_REPORT_CREATED' and entity_id = ?",
                UUID.fromString(ids.getFirst()))).isEqualTo(1);
    }

    @Test
    void aJobSiteHasOneReportPerDay() {
        report(site, TODAY, "DRAFT");

        assertThatThrownBy(() -> report(site, TODAY, "DRAFT"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_site_reports_site_date");
    }

    @Test
    void aSubmittedReportHasItsSubmissionAndRequiredContent() {
        assertThatThrownBy(() -> jdbc.update("""
                insert into site_reports (job_site_id, project_id, report_date, status, author_employee_id,
                                          weather_condition, work_performed, created_at, updated_at)
                values (?, ?, ?, 'SUBMITTED', ?, 'SUNNY', 'Trench dug.', now(), now())""",
                site, project, TODAY, writer.employeeId()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_reports_submitted");
        assertThatThrownBy(() -> jdbc.update("""
                insert into site_reports (job_site_id, project_id, report_date, status, author_employee_id,
                                          work_performed, submitted_at, submitted_by_employee_id, created_at,
                                          updated_at)
                values (?, ?, ?, 'SUBMITTED', ?, 'Trench dug.', now(), ?, now(), now())""",
                site, project, TODAY, writer.employeeId(), writer.employeeId()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_reports_submitted");
    }

    @Test
    void quantitiesArePositiveAndNamed() {
        UUID report = report(site, TODAY, "DRAFT");

        assertThatThrownBy(() -> quantity(report, 0, "Trench dug", "0", "METER"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_report_quantities_quantity");
        assertThatThrownBy(() -> quantity(report, 0, "   ", "5", "METER"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_report_quantities_activity");
        assertThatThrownBy(() -> quantity(report, 30, "Trench dug", "5", "METER"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_report_quantities_position");
        assertThatThrownBy(() -> quantity(report, 0, "Trench dug", "5", "KILOGRAM"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_site_report_quantities_unit");

        quantity(report, 0, "Trench dug", "12.50", "METER");
        jdbc.update("delete from site_reports where id = ?", report);
        assertThat(count("select count(*) from site_report_quantities where report_id = ?", report)).isZero();
    }

    private UUID report(UUID jobSite, LocalDate date, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into site_reports (id, job_site_id, project_id, report_date, status, author_employee_id,
                                          created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, now(), now())""", id, jobSite, project, date, status, writer.employeeId());
        return id;
    }

    private void quantity(UUID report, int position, String activity, String quantity, String unit) {
        jdbc.update("""
                insert into site_report_quantities (report_id, position, activity, quantity, unit)
                values (?, ?, ?, ?::numeric, ?)""", report, position, activity, quantity, unit);
    }

    private static List<MockHttpServletResponse> concurrently(List<Callable<MockHttpServletResponse>> tasks)
            throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(tasks.size())) {
            List<Future<MockHttpServletResponse>> futures = new ArrayList<>();
            for (Callable<MockHttpServletResponse> task : tasks) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return task.call();
                }));
            }
            start.countDown();
            List<MockHttpServletResponse> results = new ArrayList<>();
            for (Future<MockHttpServletResponse> future : futures) {
                results.add(future.get());
            }
            return results;
        }
    }
}
