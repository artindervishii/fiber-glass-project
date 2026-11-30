package com.fiberglassaa.attendance;

/** Verdict on an event that does not depend on any other event; decided once when it is stored. */
enum EventGate {
    ACCEPT,
    /** Valid but flagged for a supervisor (no location, job site not assigned, large clock skew, system stop). */
    REVIEW,
    /** Invalid input (unknown time zone, VOID without target, occurred after it was sent). */
    REJECT
}
