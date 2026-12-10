package com.fiberglassaa.scheduling;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Objects;

/**
 * When a scheduled shift starts and ends, as wall-clock times in the employee's time zone. An end before the start
 * means the shift ends the next day; it still belongs to the day it starts on.
 */
public record ShiftTimes(LocalTime start, LocalTime end) {

    public ShiftTimes {
        Objects.requireNonNull(start, "start");
        Objects.requireNonNull(end, "end");
        if (start.equals(end)) {
            throw new IllegalArgumentException("A shift's start and end must differ");
        }
    }

    /** The shift ends on the day after it starts. */
    public boolean overnight() {
        return end.isBefore(start);
    }

    /**
     * The start on the given day in the zone. A time that falls into a daylight-saving gap moves forward by the gap;
     * an ambiguous time in the autumn overlap takes the earlier offset.
     */
    public ZonedDateTime startOn(LocalDate day, ZoneId zone) {
        return ZonedDateTime.of(day, start, zone);
    }

    /** The end of the shift that starts on the given day, the next day for an overnight shift (same DST rules). */
    public ZonedDateTime endOf(LocalDate day, ZoneId zone) {
        return ZonedDateTime.of(overnight() ? day.plusDays(1) : day, end, zone);
    }
}
