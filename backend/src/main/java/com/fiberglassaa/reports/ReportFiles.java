package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportFormat;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Writes a prepared report as CSV, XLSX or PDF in one language: headers, sheet names, codes in cells, totals rows and
 * PDF chrome come from {@link ReportText}. Numbers stay numbers; CSV keeps dates as {@code 2026-11-27}, XLSX writes
 * date cells and PDF the language's date format.
 */
final class ReportFiles {

    private ReportFiles() {
    }

    /** Writes the whole report and returns its number of rows. The company logo, if any, goes on PDF title pages. */
    static long write(PreparedReport report, ReportFormat format, OutputStream out, ReportText text, String subtitle,
                      byte @Nullable [] logo) throws IOException {
        List<ReportColumn> columns = report.columns();
        return switch (format) {
            case CSV -> {
                CsvWriter csv = new CsvWriter(out);
                csv.row(columns.stream().map(text::header).toList());
                long rows = writeRows(report, text, csv);
                csv.flush();
                yield rows;
            }
            case XLSX -> {
                XlsxReportWriter xlsx = new XlsxReportWriter(out, text.title(report.key()), columns,
                        ReportCatalog.documentPerEmployee(report.key()), text.fileWords(columns));
                long rows = writeRows(report, text, xlsx);
                xlsx.finish();
                yield rows;
            }
            case PDF -> {
                try (PdfReportWriter pdf = new PdfReportWriter(out, text.title(report.key()), subtitle, columns,
                        ReportCatalog.documentPerEmployee(report.key()), logo, text.fileWords(columns))) {
                    long rows = writeRows(report, text, pdf);
                    pdf.finish();
                    yield rows;
                }
            }
        };
    }

    /** The rows with their codes, booleans and totals labels in the file's language. */
    private static long writeRows(PreparedReport report, ReportText text, ReportRowSink target) throws IOException {
        List<ReportColumn> columns = report.columns();
        long[] count = {0};
        report.body().writeTo(new ReportRowSink() {
            @Override
            public void row(List<?> cells) throws IOException {
                List<@Nullable Object> shown = new ArrayList<>(cells.size());
                for (int c = 0; c < cells.size(); c++) {
                    shown.add(c < columns.size() ? text.cell(columns.get(c), cells.get(c)) : cells.get(c));
                }
                target.row(shown);
                count[0]++;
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
        });
        return count[0];
    }
}
