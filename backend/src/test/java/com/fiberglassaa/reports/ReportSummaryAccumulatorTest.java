package com.fiberglassaa.reports;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.reports.api.ReportSummary;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The preview's tiles: what a monthly timesheet run adds up to. */
class ReportSummaryAccumulatorTest {

    @Test
    void countsEmployeesTeamsMinutesAndLeaveDays() {
        ReportSummaryAccumulator summary = new ReportSummaryAccumulator(ReportCatalog.MONTHLY_TIMESHEET_COLUMNS);
        summary.accept(day("E-1", "Crew A", "WORKDAY", 510, 30, null));
        summary.accept(day("E-1", "Crew A", "WORKDAY", 0, 0, "ANNUAL"));
        summary.accept(day("E-2", "Crew A", "WORKDAY", 0, 0, "SICK"));
        summary.accept(day("E-2", "Crew A", "WEEKEND", 120, 120, null));
        summary.accept(day("E-3", null, "WORKDAY", 480, 0, null));

        ReportSummary result = summary.result();

        assertThat(result.rows()).isEqualTo(5);
        assertThat(result.employees()).isEqualTo(3);
        assertThat(result.teams()).isEqualTo(1);
        assertThat(result.totals()).contains(new ReportSummary.Total("workedMinutes", BigDecimal.valueOf(1110)),
                new ReportSummary.Total("overtimeMinutes", BigDecimal.valueOf(150)));
        assertThat(result.totals()).extracting(ReportSummary.Total::column)
                .containsExactly("breakMinutes", "workedMinutes", "targetMinutes", "creditedMinutes",
                        "overtimeMinutes");
        assertThat(result.counts()).contains(new ReportSummary.ValueCount("leaveType", "ANNUAL", 1),
                new ReportSummary.ValueCount("leaveType", "SICK", 1),
                new ReportSummary.ValueCount("dayType", "WORKDAY", 4),
                new ReportSummary.ValueCount("approvalStatus", "APPROVED", 5));
    }

    @Test
    void aReportWithoutEmployeesOrTeamsLeavesThemOut() {
        ReportSummary result = new ReportSummaryAccumulator(ReportCatalog.LEAVE_REQUEST_COLUMNS).result();

        assertThat(result.rows()).isZero();
        assertThat(result.teams()).isNull();
        assertThat(result.employees()).isZero();
        assertThat(result.totals()).extracting(ReportSummary.Total::value).containsOnly(BigDecimal.ZERO);
    }

    private static List<Object> day(String number, String team, String dayType, int worked, int overtime,
                                    String leave) {
        return Arrays.asList(number, "Name " + number, team, "2026-11-02", dayType, "Europe/Berlin", null, null, 0,
                worked, 480, worked, overtime, null, leave, "APPROVED");
    }
}
