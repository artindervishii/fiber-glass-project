package com.fiberglassaa.briefings;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

/** Database guarantees for briefings: one confirmation per recipient under concurrency, and the table constraints. */
@IntegrationTest
class BriefingConstraintsTest {

    private static final int THREADS = 6;

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void concurrentConfirmationsOfOneRecipientCountOnce() throws Exception {
        Account worker = data.account("EMPLOYEE");
        UUID briefing = briefing("PUBLISHED", null);
        recipient(briefing, worker.employeeId());
        String token = bearer(tokens.appAccessToken(worker.userId(), worker.employeeId(), "EMPLOYEE"));

        List<MockHttpServletResponse> responses = concurrently(java.util.stream.IntStream.range(0, THREADS)
                .mapToObj(i -> (Callable<MockHttpServletResponse>) () -> mvc.perform(
                                post("/api/v1/me/briefings/{id}/confirm", briefing)
                                        .header(HttpHeaders.AUTHORIZATION, token)
                                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                        .andReturn().getResponse())
                .toList());

        assertThat(responses).allMatch(response -> response.getStatus() == 200);
        assertThat(jdbc.queryForObject("""
                select attempts from briefing_recipients where briefing_id = ? and employee_id = ?""",
                Integer.class, briefing, worker.employeeId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'BRIEFING_CONFIRMED' and entity_id = ?""",
                Integer.class, briefing)).isEqualTo(1);
    }

    @Test
    void anEmployeeIsARecipientOnce() {
        UUID briefing = briefing("PUBLISHED", null);
        UUID employee = data.employee(TestData.unique("B"));
        recipient(briefing, employee);

        assertThatThrownBy(() -> recipient(briefing, employee))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_briefing_recipients");
    }

    @Test
    void aBriefingHasAtMostOneNextRound() {
        UUID first = briefing("PUBLISHED", null);
        briefing("PUBLISHED", first);

        assertThatThrownBy(() -> briefing("DRAFT", first))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_briefings_previous");
    }

    @Test
    void aDraftMayBeArchivedWithoutEverBeingPublished() {
        jdbc.update("""
                insert into briefings (status, title, content, content_updated_at, contact_name, audience_type, due_on,
                                       created_by_user_id, created_at, updated_at)
                values ('ARCHIVED', 'T', 'C', now(), 'Office', 'ALL', current_date, ?, now(), now())""", author());

        assertThat(jdbc.queryForObject("""
                select count(*) from briefings where status = 'ARCHIVED' and published_at is null""",
                Integer.class)).isPositive();
    }

    @Test
    void publishedBriefingsHaveAPublicationTimeAndAtMostFiveQuestions() {
        assertThatThrownBy(() -> jdbc.update("""
                insert into briefings (status, title, content, content_updated_at, contact_name, audience_type, due_on,
                                       created_by_user_id, created_at, updated_at)
                values ('PUBLISHED', 'T', 'C', now(), 'Office', 'ALL', current_date, ?, now(), now())""", author()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_briefings_published");
        assertThatThrownBy(() -> jdbc.update("""
                insert into briefings (status, title, content, content_updated_at, contact_name, audience_type, due_on,
                                       questions, created_by_user_id, created_at, updated_at)
                values ('DRAFT', 'T', 'C', now(), 'Office', 'ALL', current_date,
                        '[{},{},{},{},{},{}]'::jsonb, ?, now(), now())""", author()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_briefings_questions");
        assertThatThrownBy(() -> jdbc.update("""
                insert into briefings (status, title, content, content_updated_at, audience_type, due_on,
                                       created_by_user_id, created_at, updated_at)
                values ('DRAFT', 'T', 'C', now(), 'ALL', current_date, ?, now(), now())""", author()))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_briefings_contact");
    }

    private UUID briefing(String status, UUID previous) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("""
                insert into briefings (id, status, title, content, content_updated_at, contact_name, audience_type,
                                       due_on, previous_briefing_id, published_at, created_by_user_id, created_at,
                                       updated_at)
                values (?, ?, ?, 'Read this.', ?, 'Site office', 'EMPLOYEES', ?, ?, ?, ?, ?, ?)""",
                id, status, TestData.unique("Briefing"), now, LocalDate.now().plusDays(7), previous,
                "DRAFT".equals(status) ? null : now, author(), now, now);
        return id;
    }

    private void recipient(UUID briefing, UUID employee) {
        jdbc.update("insert into briefing_recipients (briefing_id, employee_id, added_at) values (?, ?, now())",
                briefing, employee);
    }

    private UUID author() {
        return data.account("HR_MANAGER").userId();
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
