package com.fiberglassaa.reports.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "A column of a report. The dashboard localises the header from the key; files use the key as "
        + "header (CSV) or the English label (XLSX, PDF).")
public record ReportColumn(
        @Schema(example = "workedMinutes") String key,
        ReportColumnType type) {
}
