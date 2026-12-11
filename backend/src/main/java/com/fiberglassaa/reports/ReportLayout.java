package com.fiberglassaa.reports;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportColumnType;
import com.fiberglassaa.reports.api.ReportKey;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;

/**
 * The columns a run writes ("Columns: choose what appears in the file") and whether it adds totals rows ("Include a
 * totals row per employee and for the company"). Without a choice the report keeps all its columns in catalog order
 * and has no totals, so its files are exactly those of the full report.
 */
final class ReportLayout {

    /** The label of a totals row; files write it in their language ({@link ReportText#total}). */
    enum TotalLabel {
        /** One employee's rows. */
        GROUP,
        /** Everyone's rows. */
        COMPANY
    }

    /** Columns that name the group a totals row belongs to; they are kept in an employee's totals row. */
    private static final Set<String> IDENTITY = Set.of("employeeNumber", "employeeName", "team");

    private ReportLayout() {
    }

    /** The chosen column keys checked against the report: known, no duplicates, at least one. */
    static @Nullable List<String> validColumns(ReportKey report, @Nullable List<String> keys) {
        if (keys == null) {
            return null;
        }
        Set<String> known = ReportCatalog.columns(report).stream().map(ReportColumn::key).collect(Collectors.toSet());
        if (keys.isEmpty() || !known.containsAll(keys) || new HashSet<>(keys).size() != keys.size()) {
            throw ApiException.invalidField("columns", FieldErrorCode.INVALID);
        }
        return List.copyOf(keys);
    }

    /** The report with only the chosen columns, in the chosen order, and totals rows when asked for. */
    static PreparedReport apply(PreparedReport report, @Nullable List<String> keys, boolean totals) {
        if (keys == null && !totals) {
            return report;
        }
        Map<String, Integer> index = new HashMap<>();
        for (int i = 0; i < report.columns().size(); i++) {
            index.put(report.columns().get(i).key(), i);
        }
        List<String> chosen = keys != null ? validColumns(report.key(), keys)
                : report.columns().stream().map(ReportColumn::key).toList();
        int[] positions = chosen.stream().mapToInt(index::get).toArray();
        Map<String, ReportColumn> byKey = report.columns().stream()
                .collect(Collectors.toMap(ReportColumn::key, Function.identity()));
        List<ReportColumn> columns = chosen.stream().map(byKey::get).toList();
        return new PreparedReport(report.key(), report.baseName(), columns, totals ? null : report.totalRows(),
                sink -> {
                    TotalsSink totalsSink = totals ? new TotalsSink(columns, sink) : null;
                    ReportRowSink target = totalsSink != null ? totalsSink : sink;
                    report.body().writeTo(new ReportRowSink() {
                        @Override
                        public void row(List<?> cells) throws IOException {
                            List<@Nullable Object> projected = new ArrayList<>(positions.length);
                            for (int position : positions) {
                                projected.add(cells.get(position));
                            }
                            target.row(projected);
                        }

                        @Override
                        public void group(String label) throws IOException {
                            target.group(label);
                        }

                        @Override
                        public void endGroups() throws IOException {
                            target.endGroups();
                        }

                        @Override
                        public void flush() throws IOException {
                            target.flush();
                        }

                        @Override
                        public boolean wantsMore() {
                            return target.wantsMore();
                        }
                    });
                    if (totalsSink != null) {
                        totalsSink.finish();
                    }
                });
    }

    /**
     * Adds a totals row after each group (employee) and one for everyone at the end: minutes and days are summed,
     * the group's name columns kept, and the {@link TotalLabel} goes in the first other column left empty.
     */
    private static final class TotalsSink implements ReportRowSink {

        private final List<ReportColumn> columns;
        private final ReportRowSink target;
        private final BigDecimal[] groupSums;
        private final BigDecimal[] companySums;
        private @Nullable List<?> lastRow;
        private long groupRows;
        private long companyRows;
        private boolean grouped;

        TotalsSink(List<ReportColumn> columns, ReportRowSink target) {
            this.columns = columns;
            this.target = target;
            this.groupSums = new BigDecimal[columns.size()];
            this.companySums = new BigDecimal[columns.size()];
            Arrays.fill(groupSums, BigDecimal.ZERO);
            Arrays.fill(companySums, BigDecimal.ZERO);
        }

        @Override
        public void row(List<?> cells) throws IOException {
            for (int c = 0; c < columns.size(); c++) {
                if (summable(columns.get(c)) && cells.get(c) instanceof Number number) {
                    BigDecimal value = number instanceof BigDecimal decimal ? decimal
                            : number instanceof Double || number instanceof Float
                            ? BigDecimal.valueOf(number.doubleValue()) : BigDecimal.valueOf(number.longValue());
                    groupSums[c] = groupSums[c].add(value);
                    companySums[c] = companySums[c].add(value);
                }
            }
            lastRow = cells;
            groupRows++;
            companyRows++;
            target.row(cells);
        }

        @Override
        public void group(String label) throws IOException {
            closeGroup();
            grouped = true;
            target.group(label);
        }

        @Override
        public void flush() throws IOException {
            target.flush();
        }

        @Override
        public boolean wantsMore() {
            return target.wantsMore();
        }

        void finish() throws IOException {
            closeGroup();
            if (companyRows > 0) {
                if (grouped) {
                    target.endGroups();
                }
                target.row(totalsRow(companySums, null, TotalLabel.COMPANY));
            }
            target.flush();
        }

        private void closeGroup() throws IOException {
            if (grouped && groupRows > 0) {
                target.row(totalsRow(groupSums, lastRow, TotalLabel.GROUP));
            }
            Arrays.fill(groupSums, BigDecimal.ZERO);
            groupRows = 0;
        }

        private List<@Nullable Object> totalsRow(BigDecimal[] sums, @Nullable List<?> identityFrom,
                                                 TotalLabel label) {
            List<@Nullable Object> cells = new ArrayList<>(columns.size());
            boolean labelled = false;
            for (int c = 0; c < columns.size(); c++) {
                ReportColumn column = columns.get(c);
                if (summable(column)) {
                    BigDecimal sum = sums[c].stripTrailingZeros();
                    cells.add(sum.scale() <= 0 ? (Object) sum.longValueExact() : sum);
                } else if (identityFrom != null && IDENTITY.contains(column.key())) {
                    cells.add(identityFrom.get(c));
                } else if (!labelled) {
                    cells.add(label);
                    labelled = true;
                } else {
                    cells.add(null);
                }
            }
            return cells;
        }

        private static boolean summable(ReportColumn column) {
            return column.type() == ReportColumnType.MINUTES || column.type() == ReportColumnType.DAYS;
        }
    }
}
