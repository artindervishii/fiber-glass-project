package com.fiberglassaa.common.events;

import java.util.UUID;

/**
 * A scheduled export finished for its owner: {@code ready} (the file is in their export history) or failed.
 * {@code report} is the report key's name.
 */
public record ScheduledExportFinished(UUID exportId, UUID ownerUserId, String report, boolean ready) {
}
