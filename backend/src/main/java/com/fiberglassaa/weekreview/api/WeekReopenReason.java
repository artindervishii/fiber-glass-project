package com.fiberglassaa.weekreview.api;

public enum WeekReopenReason {
    /** A time correction for a day of the week was approved. */
    CORRECTION_APPROVED,
    /** An attendance event for a day of the week arrived or was resolved after the approval. */
    ATTENDANCE_CHANGED
}
