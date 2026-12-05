package com.fiberglassaa.common.events;

import java.util.UUID;

/**
 * A submitted daily site report was reopened as a draft: its open dashboard alert closes until it is submitted
 * again.
 */
public record SiteReportReopened(UUID reportId) {
}
