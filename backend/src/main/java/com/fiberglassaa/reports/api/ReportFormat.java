package com.fiberglassaa.reports.api;

public enum ReportFormat {
    /** UTF-8 with BOM, ';' separated, decimal comma (German Excel). */
    CSV,
    XLSX,
    /** A4 landscape table. */
    PDF
}
