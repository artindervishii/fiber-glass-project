package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import java.io.IOException;
import java.io.OutputStream;
import java.util.List;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

/**
 * One worksheet: a bold header of English column names (frozen), then the rows. Numbers and booleans are typed cells;
 * everything else is text, so nothing is ever evaluated as a formula. Rows are streamed, not held in memory.
 */
final class XlsxReportWriter implements ReportRowSink {

    private static final int FLUSH_EVERY = 1000;
    private static final int MAX_SHEET_NAME = 31;

    private final Workbook workbook;
    private final Worksheet sheet;
    private int nextRow = 1;

    XlsxReportWriter(OutputStream out, String sheetName, List<ReportColumn> columns) {
        this.workbook = new Workbook(out, "fiberglass-aa", "1.0");
        this.sheet = workbook.newWorksheet(sheetName.length() > MAX_SHEET_NAME
                ? sheetName.substring(0, MAX_SHEET_NAME) : sheetName);
        for (int c = 0; c < columns.size(); c++) {
            ReportColumn column = columns.get(c);
            sheet.value(0, c, ReportCatalog.label(column));
            sheet.style(0, c).bold().set();
            sheet.width(c, switch (column.type()) {
                case TEXT -> 24;
                case DATETIME -> 18;
                case DATE -> 12;
                default -> 14;
            });
        }
        sheet.freezePane(0, 1);
    }

    @Override
    public void row(List<?> cells) throws IOException {
        for (int c = 0; c < cells.size(); c++) {
            switch (cells.get(c)) {
                case null -> {
                }
                case Number number -> sheet.value(nextRow, c, number);
                case Boolean flag -> sheet.value(nextRow, c, flag);
                case Object other -> sheet.value(nextRow, c, other.toString());
            }
        }
        nextRow++;
        if (nextRow % FLUSH_EVERY == 0) {
            sheet.flush();
        }
    }

    void finish() throws IOException {
        sheet.finish();
        workbook.finish();
    }
}
