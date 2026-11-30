package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.common.error.ApiException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** {@link LeaveCalendarService#leaveDaysOf}: the same days as the single-employee lookup, in one query. */
@IntegrationTest
class LeaveCalendarBatchTest {

    private static final LocalDate FROM = LocalDate.of(2026, 12, 1);
    private static final LocalDate TO = LocalDate.of(2026, 12, 31);

    @Autowired
    LeaveCalendarService calendar;

    @Autowired
    TestData data;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void matchesTheSingleEmployeeLookupForEveryEmployee() {
        LeaveTestData leave = new LeaveTestData(jdbc);
        UUID first = data.employee(TestData.unique("L"));
        UUID second = data.employee(TestData.unique("L"));
        UUID withoutLeave = data.employee(TestData.unique("L"));
        UUID annual = leave.request(first, "ANNUAL", "APPROVED", dates("2026-12-28", "2026-12-29", "2027-01-04"),
                dates("2026-12-29"));
        leave.request(first, "SICK", "PENDING", dates("2026-12-14"));
        leave.request(first, "ANNUAL", "REJECTED", dates("2026-12-15"));
        leave.request(second, "UNPAID", "APPROVED", dates("2026-11-30", "2026-12-01"));

        Map<UUID, List<EmployeeLeaveDay>> days = calendar.leaveDaysOf(List.of(first, second, withoutLeave), FROM, TO);

        assertThat(days).containsOnlyKeys(first, second);
        for (UUID employee : List.of(first, second)) {
            assertThat(days.get(employee))
                    .extracting(day -> new LeaveDay(day.date(), day.type(), day.status(), day.paid()))
                    .containsExactlyElementsOf(calendar.leaveDays(employee, FROM, TO));
        }
        assertThat(days.get(first)).extracting(EmployeeLeaveDay::date)
                .containsExactly(LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 28), LocalDate.of(2026, 12, 29));
        assertThat(days.get(first).get(1).leaveRequestId()).isEqualTo(annual);
        assertThat(days.get(first).get(2).paid()).isFalse();
    }

    @Test
    void noEmployeesMeansNoQueryAndAReversedRangeIsRefused() {
        assertThat(calendar.leaveDaysOf(List.of(), FROM, TO)).isEmpty();
        assertThatThrownBy(() -> calendar.leaveDaysOf(List.of(UUID.randomUUID()), TO, FROM))
                .isInstanceOf(ApiException.class);
    }

    private static List<LocalDate> dates(String... values) {
        return java.util.Arrays.stream(values).map(LocalDate::parse).toList();
    }
}
