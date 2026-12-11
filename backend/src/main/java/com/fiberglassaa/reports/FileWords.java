package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;

/**
 * What the XLSX and PDF writers print besides the cells.
 *
 * @param headers      one per column, in column order
 * @param samples      one per column: the longest word its cells may hold besides figures and dates (the words of its
 *                     codes), so PDF columns can be wide enough for it; empty for columns of data
 * @param companyTotal the sheet (XLSX) or page heading (PDF) of the company total in documents per employee
 * @param signatures   the lines under each employee's rows in PDF documents per employee
 * @param pages        the footer of each PDF page
 * @param dates        how dates and times read; null keeps the text the rows hold
 */
record FileWords(List<String> headers, List<String> samples, String companyTotal, List<String> signatures,
                 PageLabel pages, @Nullable DateStyle dates) {

    FileWords {
        headers = List.copyOf(headers);
        samples = List.copyOf(samples);
        signatures = List.copyOf(signatures);
    }

    @FunctionalInterface
    interface PageLabel {
        String of(int page, int pages);
    }

    /**
     * Dates in a file's language: java.time patterns for PDF text, Excel number formats for XLSX date cells. Rows hold
     * dates as {@code 2026-11-27} and local times as {@code 2026-11-27 07:05}.
     */
    record DateStyle(DateTimeFormatter date, DateTimeFormatter dateTime, String excelDate, String excelDateTime) {

        private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
        private static final Pattern DATE_TIME = Pattern.compile("\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}");

        /** A date cell's day, or null for other text (a totals row's label). */
        static @Nullable LocalDate date(Object cell) {
            if (cell instanceof LocalDate day) {
                return day;
            }
            return cell instanceof String text && DATE.matcher(text).matches() ? LocalDate.parse(text) : null;
        }

        /** A time cell's local date and time, or null for other text. */
        static @Nullable LocalDateTime dateTime(Object cell) {
            if (cell instanceof LocalDateTime time) {
                return time;
            }
            return cell instanceof String text && DATE_TIME.matcher(text).matches()
                    ? LocalDateTime.parse(text.replace(' ', 'T')) : null;
        }
    }

    /**
     * Small tables of other modules ({@link TableExports}): the column keys in English words, dates as the rows hold
     * them and "1 / 3" page numbers. They have no groups, so no company total or signature lines.
     */
    static FileWords table(List<ReportColumn> columns) {
        return new FileWords(columns.stream().map(ReportCatalog::label).toList(),
                columns.stream().map(column -> "").toList(), "", List.of(),
                (page, pages) -> page + " / " + pages, null);
    }
}
