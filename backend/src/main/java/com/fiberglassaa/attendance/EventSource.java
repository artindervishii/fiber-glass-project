package com.fiberglassaa.attendance;

/** Where a stored attendance event came from. */
enum EventSource {
    /** Sent by the employee's app. */
    DEVICE,
    /** Added by the server: the stop at midnight of an unconfirmed session. */
    SYSTEM,
    /** Added by an approved time correction. */
    CORRECTION
}
