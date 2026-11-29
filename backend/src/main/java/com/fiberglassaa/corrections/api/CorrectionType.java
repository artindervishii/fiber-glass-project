package com.fiberglassaa.corrections.api;

public enum CorrectionType {
    /** Forgot to start: add a session or move its start. */
    MISSING_START,
    /** Forgot to stop. */
    MISSING_END,
    /** Recorded start/end times are wrong. */
    WRONG_TIMES,
    /** Recorded break duration is wrong. */
    WRONG_BREAK
}
