package com.fiberglassaa.reports.api;

/**
 * Which weeks of the weekly hours review a report lets through. A day belongs to its ISO week; the week's status is
 * the employee's review of that week.
 */
public enum ReportApproval {
    /** Only days of weeks the review approved ("Approved timesheets only"). */
    APPROVED_ONLY,
    /** Approved weeks plus weeks that have ended but are not approved yet ("Approved and waiting for approval"). */
    APPROVED_AND_WAITING,
    /** Every recorded day, running week and pending corrections included ("All recorded hours"). */
    ALL_RECORDED
}
