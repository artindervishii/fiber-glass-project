package com.fiberglassaa.reports.api;

public enum ReportExportStatus {
    /** Waiting for a worker. */
    QUEUED,
    /** Being generated ("Exporting"). */
    RUNNING,
    /** The file can be downloaded until expiresAt. */
    READY,
    /** Generation failed; see failureCode. */
    FAILED,
    /** The file was deleted after the retention period. */
    EXPIRED,
    /** Its owner cancelled it while queued or running; there is no file. */
    CANCELLED
}
