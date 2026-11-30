package com.fiberglassaa.leave;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.leave.api.LeaveRequestStatus;
import com.fiberglassaa.leave.api.LeaveType;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

@IntegrationTest
class LeaveCalendarServiceTest {

    @Autowired
    LeaveCalendarService calendar;

    @Autowired
    TestData data;

    @Autowired
    JdbcTemplate jdbc;

    LeaveTestData leave;
    UUID employee;

    @BeforeEach
    void setUp() {
        leave = new LeaveTestData(jdbc);
        employee = data.employee(TestData.unique("L"));
    }

    @Test
    void returnsPendingAndApprovedWorkingDaysInDateOrder() {
        // Wed 23 Dec – Thu 31 Dec 2026 without the weekend and Christmas (25/26 Dec).
        List<LocalDate> christmas = dates("2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30",
                "2026-12-31");
        leave.request(employee, "ANNUAL", "APPROVED", christmas, dates("2026-12-30", "2026-12-31"));
        leave.request(employee, "SICK", "PENDING", dates("2026-12-14", "2026-12-15"));
        leave.request(employee, "UNPAID", "APPROVED", dates("2026-12-18"));

        List<LeaveDay> days = calendar.leaveDays(employee, LocalDate.parse("2026-12-01"), LocalDate.parse("2026-12-29"));

        assertThat(days).containsExactly(
                new LeaveDay(LocalDate.parse("2026-12-14"), LeaveType.SICK, LeaveRequestStatus.PENDING, true),
                new LeaveDay(LocalDate.parse("2026-12-15"), LeaveType.SICK, LeaveRequestStatus.PENDING, true),
                new LeaveDay(LocalDate.parse("2026-12-18"), LeaveType.UNPAID, LeaveRequestStatus.APPROVED, false),
                new LeaveDay(LocalDate.parse("2026-12-23"), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true),
                new LeaveDay(LocalDate.parse("2026-12-24"), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true),
                new LeaveDay(LocalDate.parse("2026-12-28"), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true),
                new LeaveDay(LocalDate.parse("2026-12-29"), LeaveType.ANNUAL, LeaveRequestStatus.APPROVED, true));
    }

    @Test
    void shortfallDaysTakenAsUnpaidAreNotPaid() {
        leave.request(employee, "ANNUAL", "PENDING", dates("2027-01-11", "2027-01-12", "2027-01-13"),
                dates("2027-01-13"));

        assertThat(calendar.leaveDays(employee, LocalDate.parse("2027-01-13"), LocalDate.parse("2027-01-13")))
                .containsExactly(new LeaveDay(LocalDate.parse("2027-01-13"), LeaveType.ANNUAL,
                        LeaveRequestStatus.PENDING, false));
    }

    @Test
    void ignoresRejectedCancelledAndOtherEmployees() {
        leave.request(employee, "ANNUAL", "REJECTED", dates("2026-11-02"));
        leave.request(employee, "ANNUAL", "CANCELLED", dates("2026-11-03"));
        UUID colleague = data.employee(TestData.unique("L"));
        leave.request(colleague, "ANNUAL", "APPROVED", dates("2026-11-04"));

        assertThat(calendar.leaveDays(employee, LocalDate.parse("2026-11-01"), LocalDate.parse("2026-11-30"))).isEmpty();
        assertThat(calendar.leaveDays(colleague, LocalDate.parse("2026-11-01"), LocalDate.parse("2026-11-30")))
                .extracting(LeaveDay::date).containsExactly(LocalDate.parse("2026-11-04"));
    }

    @Test
    void rejectsAnInvertedRange() {
        assertThatThrownBy(() -> calendar.leaveDays(employee, LocalDate.parse("2026-11-02"), LocalDate.parse("2026-11-01")))
                .isInstanceOf(ApiException.class);
    }

    private static List<LocalDate> dates(String... values) {
        return java.util.Arrays.stream(values).map(LocalDate::parse).toList();
    }
}
