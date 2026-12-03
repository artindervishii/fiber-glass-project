package com.fiberglassaa.reports.api;

/** The period a scheduled run covers, counted back from the local date it runs on (company time zone). */
public enum ReportSchedulePeriod {
    /** The day before the run. */
    PREVIOUS_DAY,
    /** Monday to Sunday of the ISO week before the run's week. */
    PREVIOUS_WEEK,
    /** The calendar month before the run's month. */
    PREVIOUS_MONTH,
    /** LEAVE_BALANCES: the run's year. */
    CURRENT_YEAR,
    /** LEAVE_BALANCES: the year before the run's year. */
    PREVIOUS_YEAR
}
