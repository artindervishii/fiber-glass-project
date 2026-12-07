package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

@Schema(description = "Sends a new activation link; any earlier one stops working.")
public record SendInvitationRequest(
        @Schema(description = "EMAIL (default when absent) emails the welcome email; LINK returns the link once as "
                + "activationUrl, for copying, and sends nothing.")
        @Nullable InvitationDelivery delivery) {

    public InvitationDelivery effectiveDelivery() {
        return delivery == null ? InvitationDelivery.EMAIL : delivery;
    }
}
