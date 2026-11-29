package com.fiberglassaa.leave.api;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record LeavePreviewRequest(@NotNull LeaveType type, @NotNull LocalDate startDate, @NotNull LocalDate endDate) {
}
