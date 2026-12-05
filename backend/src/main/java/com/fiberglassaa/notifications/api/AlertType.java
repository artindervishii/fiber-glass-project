package com.fiberglassaa.notifications.api;

/** What a dashboard alert is about. The dashboard localises the text from type + params. */
public enum AlertType {
    /** An employee in the reviewer's scope submitted a leave request. */
    LEAVE_REQUEST_SUBMITTED,
    /** An employee in scope submitted a time correction. */
    CORRECTION_SUBMITTED,
    /** A synced attendance event was accepted but needs review (no location, large clock skew, system stop). */
    ATTENDANCE_NEEDS_REVIEW,
    /** Synced attendance events of an employee were rejected. */
    SYNC_PROBLEM,
    /** A working day of an employee in scope has no clock-out. */
    MISSED_CLOCK_OUT,
    /** A week the reviewer approved was reopened by an approved correction or a late attendance event. */
    WEEK_REOPENED,
    /** The reader's scheduled export is ready to download (personal: no employee). */
    REPORT_EXPORT_READY,
    /** The reader's scheduled export failed (personal: no employee). */
    REPORT_EXPORT_FAILED,
    /** An employee's qualification enters its reminder period (qualifications.manage). */
    QUALIFICATION_EXPIRING,
    /** An employee's qualification has expired (qualifications.manage). */
    QUALIFICATION_EXPIRED,
    /** A published safety briefing has recipients past its due date (briefings.manage; no employee). */
    BRIEFING_OVERDUE,
    /** A daily site report was submitted with obstructions or incidents (sitereports.read; no employee). */
    SITE_REPORT_ISSUES
}
