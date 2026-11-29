package com.fiberglassaa.organization;

/**
 * Leave policy.
 *
 * @param annualLeaveDays               default yearly entitlement (26)
 * @param carryOverExpiryMonth          carried-over days expire on this month/day of the following year (3/31)
 * @param sickCertificateRequiredFromDay a certificate is expected from this sick day on (1 = first day)
 * @param sickCertificateDueWorkingDays  certificate due on the Nth working day after the sick leave ends (1)
 */
public record LeavePolicy(
        int annualLeaveDays,
        int carryOverExpiryMonth,
        int carryOverExpiryDay,
        boolean halfDaysAllowed,
        int sickCertificateRequiredFromDay,
        int sickCertificateMaxBytes,
        int sickCertificateDueWorkingDays) {
}
