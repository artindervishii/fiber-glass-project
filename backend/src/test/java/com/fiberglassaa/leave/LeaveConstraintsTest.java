package com.fiberglassaa.leave;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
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

/** Database guarantees under concurrency: unique request numbers and no overlapping active requests. */
@IntegrationTest
class LeaveConstraintsTest {

    private static final int THREADS = 8;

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

    private final LocalDate monday = LocalDate.now(ZoneId.of("Europe/Berlin"))
            .with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusWeeks(3);

    @Test
    void concurrentSubmissionsGetDistinctRequestNumbers() throws Exception {
        List<Account> employees = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            employees.add(withoutHolidays(data.account("EMPLOYEE")));
        }

        List<MockHttpServletResponse> responses = concurrently(employees.stream()
                .map(employee -> (Callable<MockHttpServletResponse>) () -> submit(employee, monday, monday))
                .toList());

        assertThat(responses).allMatch(response -> response.getStatus() == 201);
        List<String> numbers = responses.stream().map(response -> field(response, "requestNumber")).toList();
        assertThat(numbers).doesNotHaveDuplicates().allMatch(number -> number.matches("^L-\\d{4}-\\d{4,}$"));
    }

    @Test
    void concurrentOverlappingSubmissionsOfOneEmployeeLetOnlyOneThrough() throws Exception {
        Account employee = withoutHolidays(data.account("EMPLOYEE"));

        List<MockHttpServletResponse> responses = concurrently(java.util.stream.IntStream.range(0, THREADS)
                .mapToObj(i -> (Callable<MockHttpServletResponse>) () -> submit(employee, monday, monday.plusDays(i % 3)))
                .toList());

        assertThat(responses).filteredOn(response -> response.getStatus() == 201).hasSize(1);
        assertThat(responses).filteredOn(response -> response.getStatus() != 201)
                .allMatch(response -> response.getStatus() == 409 && "LEAVE_OVERLAP".equals(field(response, "code")));
    }

    @Test
    void exclusionConstraintRejectsOverlapsOfActiveRequestsOnly() {
        UUID employee = data.employee(TestData.unique("L"));
        insert(employee, "L-2099-" + suffix(), "PENDING", monday, monday.plusDays(2));

        assertThatThrownBy(() -> insert(employee, "L-2099-" + suffix(), "APPROVED", monday.plusDays(2),
                monday.plusDays(4)))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("ex_leave_requests_no_overlap");
        // Rejected and cancelled requests don't block their days; other employees are independent.
        insert(employee, "L-2099-" + suffix(), "REJECTED", monday, monday.plusDays(2));
        insert(data.employee(TestData.unique("L")), "L-2099-" + suffix(), "PENDING", monday, monday.plusDays(2));
    }

    @Test
    void requestNumbersAreUniqueInTheDatabase() {
        String number = "L-2099-" + suffix();
        insert(data.employee(TestData.unique("L")), number, "PENDING", monday, monday);

        assertThatThrownBy(() -> insert(data.employee(TestData.unique("L")), number, "PENDING", monday, monday))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uq_leave_requests_number");
    }

    /** Moves the employee to a holiday region without holidays, so dates relative to today are working days. */
    private Account withoutHolidays(Account account) {
        jdbc.update("update employees set holiday_region = 'ZY-NO' where id = ?", account.employeeId());
        return account;
    }

    private MockHttpServletResponse submit(Account employee, LocalDate start, LocalDate end) throws Exception {
        String body = json.writeValueAsString(Map.of("type", "ANNUAL", "startDate", start, "endDate", end));
        return mvc.perform(post("/api/v1/me/leave-requests")
                        .header(HttpHeaders.AUTHORIZATION,
                                bearer(tokens.accessToken(employee.userId(), employee.employeeId(), "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse();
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

    private String field(MockHttpServletResponse response, String name) {
        try {
            return (String) json.readValue(response.getContentAsString(), Map.class).get(name);
        } catch (java.io.UnsupportedEncodingException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private void insert(UUID employee, String number, String status, LocalDate start, LocalDate end) {
        boolean decided = "APPROVED".equals(status) || "REJECTED".equals(status);
        UUID decider = decided ? data.account("HR_MANAGER").userId() : null;
        jdbc.update("""
                insert into leave_requests (request_number, employee_id, type, start_date, end_date, working_days,
                    status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, 'ANNUAL', ?, ?, 1, ?, now(), ?, ?)""",
                number, employee, start, end, status, decided ? java.sql.Timestamp.from(java.time.Instant.now()) : null,
                decider);
    }

    private static String suffix() {
        return String.valueOf(100000 + java.util.concurrent.ThreadLocalRandom.current().nextInt(900000));
    }
}
