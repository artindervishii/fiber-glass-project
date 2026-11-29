package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.OvertimeRule;

/**
 * Working-time policy (German ArbZG defaults). Minutes unless stated otherwise.
 *
 * @param breakAfterMinutes             a break of {@code breakRequiredMinutes} is due after this much work (360)
 * @param extendedBreakAfterMinutes     a break of {@code extendedBreakRequiredMinutes} in total is due after this (540)
 * @param minBreakSeconds               shorter breaks are discarded (60)
 * @param dailyLimitMinutes             daily maximum; the "Still working?" check (600)
 * @param nearLimitMinutes              warning before the limit (570)
 * @param largeClockSkewMinutes         device clock skew above this is flagged on synced events
 * @param locationRequiredToStart       without location permission, Start Work is not allowed
 * @param autoStopUnconfirmedAtMidnight an unconfirmed session past the limit is ended at midnight of its start day
 */
public record AttendancePolicy(
        int breakAfterMinutes,
        int breakRequiredMinutes,
        int extendedBreakAfterMinutes,
        int extendedBreakRequiredMinutes,
        int minBreakSeconds,
        int dailyLimitMinutes,
        int nearLimitMinutes,
        OvertimeRule overtimeRule,
        int largeClockSkewMinutes,
        boolean locationRequiredToStart,
        boolean autoStopUnconfirmedAtMidnight) {
}
