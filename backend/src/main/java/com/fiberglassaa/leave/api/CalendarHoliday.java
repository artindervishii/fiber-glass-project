package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;

public record CalendarHoliday(LocalDate date, @Schema(example = "Buß- und Bettag") String name) {
}
