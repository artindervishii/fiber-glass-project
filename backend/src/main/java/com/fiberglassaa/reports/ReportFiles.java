package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportFormat;
import java.io.IOException;
import java.io.OutputStream;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** Writes a prepared report as CSV, XLSX or PDF. */
final class ReportFiles {

    private ReportFiles() {
    }

    /** Writes the whole report and returns its number of rows. The company logo, if any, goes on PDF title pages. */
    static long write(PreparedReport report, ReportFormat format, OutputStream out, String subtitle,
                      byte @Nullable [] logo) throws IOException {
        return switch (format) {
            case CSV -> {
                CsvWriter csv = new CsvWriter(out);
                csv.row(report.columns().stream().map(ReportColumn::key).toList());
                long rows = writeRows(report, csv);
                csv.flush();
                yield rows;
            }
            case XLSX -> {
                XlsxReportWriter xlsx = new XlsxReportWriter(out, ReportCatalog.title(report.key()), report.columns(),
                        ReportCatalog.documentPerEmployee(report.key()));
                long rows = writeRows(report, xlsx);
                xlsx.finish();
                yield rows;
            }
            case PDF -> {
                try (PdfReportWriter pdf = new PdfReportWriter(out, ReportCatalog.title(report.key()), subtitle,
                        report.columns(), ReportCatalog.documentPerEmployee(report.key()), logo)) {
                    long rows = writeRows(report, pdf);
                    pdf.finish();
                    yield rows;
                }
            }
        };
    }

    private static long writeRows(PreparedReport report, ReportRowSink target) throws IOException {
        long[] count = {0};
        report.body().writeTo(new ReportRowSink() {
            @Override
            public void row(List<?> cells) throws IOException {
                target.row(cells);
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
