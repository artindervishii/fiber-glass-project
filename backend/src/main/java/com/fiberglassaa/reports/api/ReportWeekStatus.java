package com.fiberglassaa.reports.api;

/** How far the weekly hours review got with one week, over the employees of a report. */
public enum ReportWeekStatus {
    /** Every employee's week is approved. */
    APPROVED,
    /** Some are. */
    PARTLY_APPROVED,
    /** None is (or the report has no employees). */
    NOT_APPROVED
}
