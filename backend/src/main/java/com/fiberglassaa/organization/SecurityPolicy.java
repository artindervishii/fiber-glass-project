package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.MfaRequirement;

/**
 * Sign-in security policy.
 *
 * @param passwordMinLength      shortest new password, for the dashboard and the mobile app
 * @param lockoutAttempts        failed sign-ins of one login before it is locked
 * @param lockoutMinutes         how long that lock lasts
 * @param webIdleTimeoutMinutes  a dashboard session without requests for this long has to sign in again
 * @param temporaryPasswordHours  how long a temporary password from an administrator works
 * @param invitationValidityHours how long an activation (invitation) link works
 */
public record SecurityPolicy(MfaRequirement mfaRequirement, int passwordMinLength, int lockoutAttempts,
                             int lockoutMinutes, int webIdleTimeoutMinutes, int temporaryPasswordHours,
                             int invitationValidityHours) {
}
