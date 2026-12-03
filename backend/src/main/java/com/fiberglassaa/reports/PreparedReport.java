package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportColumn;
import com.fiberglassaa.reports.api.ReportKey;
import java.io.IOException;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * A report whose access and filters were checked; {@code body} produces its rows page by page.
 *
 * @param baseName  file name without extension, e.g. {@code timesheets_2026-11-01_2026-11-30}
 * @param totalRows rows of the whole report when known without running it
 */
record PreparedReport(ReportKey key, String baseName, List<ReportColumn> columns, @Nullable Long totalRows,
                      Body body) {

    @FunctionalInterface
    interface Body {
        void writeTo(ReportRowSink sink) throws IOException;
    }
}
