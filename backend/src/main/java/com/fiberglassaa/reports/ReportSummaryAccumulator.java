package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportSummary;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/** Adds up a report's rows as they stream past: row count, distinct employees and teams, column sums, value counts. */
final class ReportSummaryAccumulator {

    /** Text columns whose values are a small set of codes worth counting. */
    static final Set<String> COUNTED = Set.of("dayType", "leaveType", "approvalStatus", "status", "absence",
            "leaveStatus", "type");

    private final int employeeColumn;
    private final int teamColumn;
    private final List<Integer> summed = new ArrayList<>();
    private final List<Integer> counted = new ArrayList<>();
    private final List<ReportColumn> columns;
    private final BigDecimal[] sums;
    private final Map<Integer, Map<String, Long>> counts = new LinkedHashMap<>();
    private final Set<Object> employees = new HashSet<>();
    private final Set<Object> teams = new HashSet<>();
    private long rows;

    ReportSummaryAccumulator(List<ReportColumn> columns) {
        this.columns = List.copyOf(columns);
        int employee = -1;
        int team = -1;
        for (int c = 0; c < columns.size(); c++) {
            ReportColumn column = columns.get(c);
            if (column.key().equals("employeeNumber")) {
                employee = c;
            } else if (column.key().equals("team")) {
                team = c;
            }
            if (column.type() == ReportColumnType.MINUTES || column.type() == ReportColumnType.DAYS) {
                summed.add(c);
            } else if (column.type() == ReportColumnType.TEXT && COUNTED.contains(column.key())) {
                counted.add(c);
                counts.put(c, new LinkedHashMap<>());
            }
        }
        this.employeeColumn = employee;
        this.teamColumn = team;
        this.sums = new BigDecimal[columns.size()];
        for (int c : summed) {
            sums[c] = BigDecimal.ZERO;
        }
    }

    void accept(List<?> cells) {
        rows++;
        if (employeeColumn >= 0) {
            add(employees, cell(cells, employeeColumn));
        }
        if (teamColumn >= 0) {
            add(teams, cell(cells, teamColumn));
        }
        for (int c : summed) {
            BigDecimal number = number(cell(cells, c));
            if (number != null) {
                sums[c] = sums[c].add(number);
            }
        }
        for (int c : counted) {
            Object value = cell(cells, c);
            if (value != null && !value.toString().isBlank()) {
                counts.get(c).merge(value.toString(), 1L, Long::sum);
            }
        }
    }

    ReportSummary result() {
        List<ReportSummary.Total> totals = summed.stream()
                .map(c -> new ReportSummary.Total(columns.get(c).key(), sums[c])).toList();
        List<ReportSummary.ValueCount> valueCounts = new ArrayList<>();
        counts.forEach((c, byValue) -> byValue.forEach((value, count) ->
                valueCounts.add(new ReportSummary.ValueCount(columns.get(c).key(), value, count))));
        return new ReportSummary(rows, employeeColumn >= 0 ? employees.size() : null,
                teamColumn >= 0 ? teams.size() : null, totals, List.copyOf(valueCounts));
    }

    private static void add(Set<Object> distinct, @Nullable Object value) {
        if (value != null) {
            distinct.add(value);
        }
    }

    private static @Nullable Object cell(List<?> cells, int index) {
        return index < cells.size() ? cells.get(index) : null;
    }

    private static @Nullable BigDecimal number(@Nullable Object value) {
        return switch (value) {
            case null -> null;
            case BigDecimal decimal -> decimal;
            case Integer whole -> BigDecimal.valueOf(whole);
            case Long whole -> BigDecimal.valueOf(whole);
            case Double fraction -> BigDecimal.valueOf(fraction);
            case Number other -> new BigDecimal(other.toString());
            default -> null;
        };
    }
}
