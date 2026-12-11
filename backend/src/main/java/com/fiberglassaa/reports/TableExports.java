package com.fiberglassaa.reports;

import com.fiberglassaa.organization.CompanyLogoService;
import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportFormat;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

/**
 * Small tables other modules export directly (the qualification list, a briefing's proof of instruction), written
 * with the reports module's CSV, XLSX and PDF writers: CSV headers are the column keys, XLSX and PDF headers the
 * keys in English words ({@link FileWords#table}), and the PDF carries the company logo. Titles and cells come from the
 * caller as they are. The caller checks permissions and audits the export before
 * anything is sent.
 */
@Component
public class TableExports {

    /**
     * A table to send. Cells follow {@link CsvWriter#row}: text, numbers, booleans or null; dates and times are
     * strings already. {@code subtitle} appears under the title on the PDF only.
     */
    public record Table(String fileName, ReportFormat format, String title, String subtitle,
                        List<ReportColumn> columns, List<? extends List<?>> rows) {
    }

    private final CompanyLogoService logos;

    TableExports(CompanyLogoService logos) {
        this.logos = logos;
    }

    /** File name extension of a format, without the dot. */
    public static String extension(ReportFormat format) {
        return ReportCatalog.extension(format);
    }

    /** Sends the table as a download that is not cached. */
    public void send(Table table, HttpServletResponse response) throws IOException {
        response.setContentType(ReportCatalog.contentType(table.format()));
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(table.fileName(), StandardCharsets.UTF_8).build().toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        write(table, response.getOutputStream());
    }

    void write(Table table, OutputStream out) throws IOException {
        switch (table.format()) {
            case CSV -> {
                CsvWriter csv = new CsvWriter(out);
                csv.row(table.columns().stream().map(ReportColumn::key).toList());
                for (List<?> row : table.rows()) {
                    csv.row(row);
                }
                csv.flush();
            }
            case XLSX -> {
                XlsxReportWriter xlsx = new XlsxReportWriter(out, table.title(), table.columns(), false,
                        FileWords.table(table.columns()));
                for (List<?> row : table.rows()) {
                    xlsx.row(row);
                }
                xlsx.finish();
            }
            case PDF -> {
                byte[] logo = logos.current().map(CompanyLogoService.Logo::content).orElse(null);
                try (PdfReportWriter pdf = new PdfReportWriter(out, table.title(), table.subtitle(), table.columns(),
                        false, logo, FileWords.table(table.columns()))) {
                    for (List<?> row : table.rows()) {
                        pdf.row(row);
                    }
                    pdf.finish();
                }
            }
        }
    }
}
