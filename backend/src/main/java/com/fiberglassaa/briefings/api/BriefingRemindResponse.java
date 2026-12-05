package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;

public record BriefingRemindResponse(@Schema(description = "Pending recipients reminded.", example = "5") int notified) {
}
