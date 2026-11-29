package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

@Schema(description = "A day in the range that does not count as a working day.")
public record ExcludedDate(
        LocalDate date,
        @Schema(description = "WEEKEND covers every day without target in the employee's schedule.") ExcludedDateReason reason,
        @Schema(example = "1. Weihnachtstag") @Nullable String holidayName) {
}
