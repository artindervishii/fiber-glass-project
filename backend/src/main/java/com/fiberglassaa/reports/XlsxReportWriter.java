package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import java.io.IOException;
import java.io.OutputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;
import org.jspecify.annotations.Nullable;

/**
 * Worksheets with a bold header of column names in the file's language (frozen, each column at least as wide as its
 * header), then the rows. Numbers and booleans are typed cells, and with a {@link FileWords.DateStyle} dates and
 * times are date cells in the language's format; everything else is text, so nothing is ever evaluated as a formula.
 * Rows are streamed, not held in memory. One worksheet holds the whole report, or, for documents per employee, each
 * employee gets a worksheet named after them and the company total one of its own.
 */
final class XlsxReportWriter implements ReportRowSink {

    private static final int FLUSH_EVERY = 1000;
    private static final int MAX_SHEET_NAME = 31;
    /** Bold header text is wider than the digits Excel measures columns in. */
    private static final double HEADER_CHAR_WIDTH = 1.15;
    private static final double MAX_WIDTH = 60;

    private final Workbook workbook;
    private final List<ReportColumn> columns;
    private final String title;
    private final boolean sheetPerGroup;
    private final FileWords words;
    private final Set<String> sheetNames = new HashSet<>();
    private @Nullable Worksheet sheet;
    private int nextRow;

    XlsxReportWriter(OutputStream out, String title, List<ReportColumn> columns, boolean sheetPerGroup,
                     FileWords words) {
        this.workbook = new Workbook(out, "fiberglass-aa", "1.0");
        this.columns = columns;
        this.title = title;
        this.sheetPerGroup = sheetPerGroup;
        this.words = words;
        if (!sheetPerGroup) {
            open(title);
        }
    }

    @Override
    public void row(List<?> cells) throws IOException {
        Worksheet target = sheet != null ? sheet : open(title);
        for (int c = 0; c < cells.size(); c++) {
            switch (cells.get(c)) {
                case null -> {
                }
                case Number number -> target.value(nextRow, c, number);
                case Boolean flag -> target.value(nextRow, c, flag);
                case Object other -> text(target, c, other);
            }
        }
        nextRow++;
        if (nextRow % FLUSH_EVERY == 0) {
            target.flush();
        }
    }

    @Override
    public void group(String label) throws IOException {
        if (sheetPerGroup) {
            close();
            open(label);
        }
    }

    @Override
    public void endGroups() throws IOException {
        if (sheetPerGroup) {
            close();
            open(words.companyTotal());
        }
    }

    void finish() throws IOException {
        if (sheet == null) {
            open(title);
        }
        close();
        workbook.finish();
    }

    private Worksheet open(String name) {
        Worksheet opened = workbook.newWorksheet(uniqueName(name));
        for (int c = 0; c < columns.size(); c++) {
            ReportColumn column = columns.get(c);
            String header = words.headers().get(c);
            opened.value(0, c, header);
            opened.style(0, c).bold().set();
            double width = switch (column.type()) {
                case TEXT -> 24;
                case DATETIME -> 18;
                case DATE -> 12;
                default -> 14;
            };
            opened.width(c, Math.max(width, Math.min(MAX_WIDTH, header.length() * HEADER_CHAR_WIDTH + 2)));
        }
        opened.freezePane(0, 1);
        sheet = opened;
        nextRow = 1;
        return opened;
    }

    /** A date or time as a date cell in the file's format; any other value as text. */
    private void text(Worksheet target, int c, Object value) {
        FileWords.DateStyle dates = words.dates();
        if (dates != null) {
            switch (columns.get(c).type()) {
                case DATE -> {
                    LocalDate day = FileWords.DateStyle.date(value);
                    if (day != null) {
                        target.value(nextRow, c, day);
                        target.style(nextRow, c).format(dates.excelDate()).set();
                        return;
                    }
                }
                case DATETIME -> {
                    LocalDateTime time = FileWords.DateStyle.dateTime(value);
                    if (time != null) {
                        target.value(nextRow, c, time);
                        target.style(nextRow, c).format(dates.excelDateTime()).set();
                        return;
                    }
                }
                default -> {
                }
            }
        }
        target.value(nextRow, c, value.toString());
    }

    private void close() throws IOException {
        if (sheet != null) {
            sheet.finish();
            sheet = null;
        }
    }

    /** Sheet names: at most 31 characters, none of []:*?/\, unique ignoring case. */
    private String uniqueName(String wanted) {
        String base = wanted.replaceAll("[\\[\\]:*?/\\\\]", " ").strip();
        if (base.isEmpty()) {
            base = "Sheet";
        }
        String name = cut(base, MAX_SHEET_NAME);
        for (int n = 2; !sheetNames.add(name.toLowerCase(Locale.ROOT)); n++) {
            String suffix = " (" + n + ")";
            name = cut(base, MAX_SHEET_NAME - suffix.length()) + suffix;
        }
        return name;
    }

    private static String cut(String value, int length) {
        return value.length() > length ? value.substring(0, length).strip() : value;
    }
}
