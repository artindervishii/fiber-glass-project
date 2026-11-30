package com.fiberglassaa.leave.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Public holidays of one region inside the calendar period.")
public record RegionHolidays(
        @Schema(example = "DE-SN") String region,
        @Schema(description = "In date order.") List<CalendarHoliday> holidays) {
}
