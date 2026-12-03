package com.fiberglassaa.reports;

import java.io.IOException;
import java.util.List;

/**
 * Receives the rows of a report run, cells in column order: text, {@link Integer}, {@link Long}, {@link Double},
 * {@link Boolean} or null for an empty cell.
 */
interface ReportRowSink {

    void row(List<?> cells) throws IOException;

    /** Called after each page of rows. */
    default void flush() throws IOException {
    }

    /** False once the sink needs no more rows (a preview that is full). */
    default boolean wantsMore() {
        return true;
    }
}
