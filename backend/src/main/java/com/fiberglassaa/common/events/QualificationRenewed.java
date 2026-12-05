package com.fiberglassaa.common.events;

import java.util.UUID;

/** A qualification record's expiry changed or the record was deleted: its open dashboard alerts close. */
public record QualificationRenewed(UUID qualificationId) {
}
