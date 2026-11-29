package com.fiberglassaa.common.events;

import java.time.Instant;
import java.util.UUID;

/** A time correction request was approved or rejected. */
public record TimeCorrectionDecided(UUID correctionId, UUID employeeId, Decision decision, Instant decidedAt) {
}
