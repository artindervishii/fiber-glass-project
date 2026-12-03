package com.fiberglassaa.common.events;

import java.util.UUID;

/** An employee withdrew their pending time correction request. */
public record TimeCorrectionCancelled(UUID correctionId, UUID employeeId) {
}
