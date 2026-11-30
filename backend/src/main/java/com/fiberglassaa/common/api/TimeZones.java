package com.fiberglassaa.common.api;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.time.DateTimeException;
import java.time.ZoneId;

/** Validation of IANA time zone IDs from requests. */
public final class TimeZones {

    private TimeZones() {
    }

    /** The zone ID unchanged, or VALIDATION_FAILED on {@code field}. */
    public static String requireValid(String zoneId, String field) {
        try {
            ZoneId.of(zoneId);
            return zoneId;
        } catch (DateTimeException ex) {
            throw ApiException.invalidField(field, FieldErrorCode.INVALID);
        }
    }
}
