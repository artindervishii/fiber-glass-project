package com.fiberglassaa.briefings.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "The briefing's PDF; download it with GET /me/briefings/{id}/attachment.")
public record MyBriefingAttachment(String fileName, long sizeBytes) {
}
