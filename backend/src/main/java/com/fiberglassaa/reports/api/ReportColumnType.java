package com.fiberglassaa.reports.api;

/** How to show a column's values. */
public enum ReportColumnType {
    TEXT,
    /** A plain count. */
    NUMBER,
    /** Integer minutes; show as hours. */
    MINUTES,
    /** Full days. */
    DAYS,
    /** YYYY-MM-DD. */
    DATE,
    /** Local "YYYY-MM-DD HH:mm" in the row's timeZone column (or the company time zone). */
    DATETIME,
    BOOLEAN
}
