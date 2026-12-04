package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * What a publisher wrote, checked: the text, the chosen audience (teams with their current names, or employees)
 * and how it is delivered. The body is empty only in drafts.
 */
record AnnouncementContent(String title, String body, AnnouncementAudience audience, List<AnnouncementTeam> teams,
                           Set<UUID> employeeIds, AnnouncementPriority priority, boolean confirmationRequested,
                           @Nullable Instant eventStartsAt, @Nullable Instant eventEndsAt,
                           @Nullable String locationName, @Nullable String locationAddress) {

    AnnouncementContent {
        teams = List.copyOf(teams);
        employeeIds = Set.copyOf(employeeIds);
    }
}
