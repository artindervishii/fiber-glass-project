package com.fiberglassaa.reports.api;

/** Whether a week's days are in a report run with the chosen {@link ReportApproval}. */
public enum ReportWeekInclusion {
    /** For every employee. */
    INCLUDED,
    /** For some employees only. */
    PARTLY_INCLUDED,
    /** For none. */
    EXCLUDED
}
