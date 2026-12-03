package com.fiberglassaa.weekreview.api;

/** Where an employee's week stands in the weekly hours review. Nothing is locked in any status. */
public enum WeekReviewStatus {
    /** Nobody has approved or questioned the week yet. */
    NOT_REVIEWED,
    APPROVED,
    /** The reviewer asked the employee about the week; open until it is approved. */
    CLARIFICATION_REQUESTED,
    /** Approved earlier, then changed by an approved correction or a late attendance event: review again. */
    REOPENED
}
