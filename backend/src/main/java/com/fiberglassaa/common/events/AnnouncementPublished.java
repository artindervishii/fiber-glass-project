package com.fiberglassaa.common.events;

import java.util.UUID;

/** A company announcement or team update was published. */
public record AnnouncementPublished(UUID announcementId) {
}
