package com.fiberglassaa.qualifications;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

/** Database guarantees for qualifications: unique type names under concurrency, and valid date ranges. */
@IntegrationTest
class QualificationConstraintsTest {

    private static final int THREADS = 6;

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper json;

    @Test
    void concurrentTypesWithOneNameLetOnlyOneThrough() throws Exception {
        Account hr = data.account("HR_MANAGER", "EMPLOYEE");
        String token = bearer(tokens.accessToken(hr.userId(), hr.employeeId(), "HR_MANAGER"));
        String name = TestData.unique("Confined spaces");

        List<MockHttpServletResponse> responses = concurrently(java.util.stream.IntStream.range(0, THREADS)
                .mapToObj(i -> (Callable<MockHttpServletResponse>) () -> mvc.perform(
                                post("/api/v1/qualification-types").header(HttpHeaders.AUTHORIZATION, token)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(json.writeValueAsString(Map.of("name",
                                                i % 2 == 0 ? name : name.toUpperCase(), "reminderDays", 30))))
                        .andReturn().getResponse())
                .toList());

        assertThat(responses).filteredOn(response -> response.getStatus() == 201).hasSize(1);
        assertThat(responses).filteredOn(response -> response.getStatus() != 201)
                .allMatch(response -> response.getStatus() == 409);
        assertThat(jdbc.queryForObject("select count(*) from qualification_types where lower(name) = lower(?)",
                Integer.class, name)).isEqualTo(1);
    }

    @Test
    void aRecordCannotExpireBeforeItWasIssued() {
        UUID type = UUID.randomUUID();
        jdbc.update("""
                insert into qualification_types (id, name, reminder_days, created_at, updated_at)
                values (?, ?, 30, now(), now())""", type, TestData.unique("Type"));
        UUID employee = data.employee(TestData.unique("Q"));
        UUID author = data.account("HR_MANAGER").userId();
        LocalDate issued = LocalDate.of(2026, 3, 1);

        assertThatThrownBy(() -> insert(employee, type, issued, issued.minusDays(1), author))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ck_qualifications_dates");
        // Same day and no expiry are both fine.
        insert(employee, type, issued, issued, author);
        insert(employee, type, issued, null, author);
    }

    private void insert(UUID employee, UUID type, LocalDate issuedOn, LocalDate expiresOn, UUID author) {
        jdbc.update("""
                insert into qualifications (employee_id, type_id, issued_on, expires_on, created_by_user_id, created_at,
                                            updated_at)
                values (?, ?, ?, ?, ?, now(), now())""", employee, type, issuedOn, expiresOn, author);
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
