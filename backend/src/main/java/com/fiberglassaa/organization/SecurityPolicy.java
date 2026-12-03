package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.MfaRequirement;

/** Sign-in security policy of the dashboard. */
public record SecurityPolicy(MfaRequirement mfaRequirement) {
}
