package com.fiberglassaa.scheduling;

import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

/** A day in a range that is not a working day. {@code holidayName} is set for HOLIDAY. */
public record DayOff(LocalDate date, DayOffReason reason, @Nullable String holidayName) {
}
