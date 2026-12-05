package com.fiberglassaa.common.events;

import java.util.UUID;

/**
 * A briefing has no overdue recipients any more (everyone confirmed, it was archived or its due date moved): its open
 * overdue alert closes.
 */
public record BriefingSettled(UUID briefingId) {
}
