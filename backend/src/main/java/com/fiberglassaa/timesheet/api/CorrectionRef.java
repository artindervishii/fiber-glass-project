package com.fiberglassaa.timesheet.api;

import com.fiberglassaa.corrections.api.CorrectionStatus;
import com.fiberglassaa.corrections.api.CorrectionType;
import java.util.UUID;

public record CorrectionRef(UUID id, CorrectionType type, CorrectionStatus status) {
}
