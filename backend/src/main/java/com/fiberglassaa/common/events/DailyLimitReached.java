package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/** An open session reached the daily working-time limit ("Still working?" check). */
public record DailyLimitReached(UUID employeeId, UUID sessionId, LocalDate date) {
}
