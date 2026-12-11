package com.fiberglassaa.reports;

import java.io.IOException;
import java.util.List;

/**
 * Receives the rows of a report run, cells in column order: text, {@link Integer}, {@link Long}, {@link Double},
 * {@link java.math.BigDecimal}, {@link Boolean}, a {@link ReportLayout.TotalLabel} in totals rows, or null for an
 * empty cell. Codes, dates and times are text; files put them into words and formats ({@link ReportFiles}).
 */
interface ReportRowSink {

    void row(List<?> cells) throws IOException;

    /**
     * The rows that follow belong to a new group (one employee's days), named by {@code label}. Files may start a
     * sheet or page per group; most sinks ignore it.
     */
    default void group(String label) throws IOException {
    }

    /** The rows that follow (the company total) belong to no group. */
    default void endGroups() throws IOException {
    }

    /** Called after each page of rows. */
    default void flush() throws IOException {
    }

    /** False once the sink needs no more rows (a preview that is full). */
    default boolean wantsMore() {
        return true;
    }
}
