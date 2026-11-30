package com.fiberglassaa.identity;

import java.time.LocalTime;

/** Local-time window in which pushes are muted. The window may cross midnight (20:00 to 05:30). */
public record QuietHoursWindow(boolean enabled, LocalTime start, LocalTime end) {

    /** Whether the local time falls inside the window (start inclusive, end exclusive). */
    public boolean contains(LocalTime time) {
        if (!enabled || start.equals(end)) {
            return false;
        }
        if (start.isBefore(end)) {
            return !time.isBefore(start) && time.isBefore(end);
        }
        return !time.isBefore(start) || time.isBefore(end);
    }
}
