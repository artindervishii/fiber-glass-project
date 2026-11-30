package com.fiberglassaa.common.events;

import java.util.UUID;

/** A user logged out on one device; its push registration must stop receiving that user's notifications. */
public record DeviceSignedOut(UUID userId, String deviceId) {
}
