package com.fiberglassaa.common.events;

import java.time.LocalDate;
import java.util.UUID;

/**
 * A daily site report was submitted. Alerts are about obstructions and incidents only and name the job site and day,
 * so the event carries whether there are any, not their text.
 */
public record SiteReportSubmitted(UUID reportId, UUID jobSiteId, String jobSiteName, LocalDate date,
                                  boolean hasObstructions, boolean hasIncidents) {
}
