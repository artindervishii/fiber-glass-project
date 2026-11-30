package com.fiberglassaa.common.api;

import com.fiberglassaa.common.error.ApiException;

/** Optimistic locking for update requests that carry the version the client last read. */
public final class Versions {

    private Versions() {
    }

    /** CONFLICT when the client edited an outdated copy. */
    public static void require(long current, Long expected) {
        if (expected == null || current != expected) {
            throw ApiException.conflict("The resource was changed by someone else. Reload it.");
        }
    }
}
