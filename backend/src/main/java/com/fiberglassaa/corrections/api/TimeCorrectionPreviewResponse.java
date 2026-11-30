package com.fiberglassaa.corrections.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "The day's worked minutes now and if the correction were approved (\"New total for this day 8:30 h\"). "
        + "Computed by the same code as the approval.")
public record TimeCorrectionPreviewResponse(
        @Schema(description = "Worked minutes of the day as recorded now.", example = "0") int currentWorkedMinutes,
        @Schema(description = "Worked minutes of the day once the correction is approved.", example = "510")
        int requestedWorkedMinutes) {
}
