package com.fiberglassaa.identity.api;

/** How a new activation link reaches the employee. */
public enum InvitationDelivery {
    /** The welcome email with the link goes to the employee's email address. */
    EMAIL,
    /** No email: the response carries the link once, for the administrator to hand over. */
    LINK
}
