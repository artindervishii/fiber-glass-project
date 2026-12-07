package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "The latest activation link (invitation) of an employee account.")
public record InvitationResponse(
        InvitationStatus status,
        @Schema(description = "Where the welcome email went; absent when the link was copied instead (MANUAL).",
                example = "anna.weber@example.com")
        @Nullable String sentTo,
        @Schema(description = "When the link was created.", example = "2026-12-03T08:00:00Z") Instant sentAt,
        @Schema(example = "2026-12-10T08:00:00Z") Instant expiresAt,
        @Nullable Instant acceptedAt,
        @Schema(description = "Deprecated, use deliveryStatus: true exactly when deliveryStatus is SENT.",
                deprecated = true)
        boolean delivered,
        @Schema(description = "What became of the welcome email. PENDING turns into SENT or FAILED within a few "
                + "minutes; show FAILED and NOT_SENT as \"couldn't send\" with resend and copy-link actions.")
        DeliveryStatus deliveryStatus,
        @Schema(description = "When deliveryStatus last changed.") @Nullable Instant deliveryUpdatedAt,
        @Schema(description = "Only in the answer to POST /employees/{id}/invitation with delivery LINK: the "
                + "activation link, shown once. It is never stored and cannot be read again.",
                example = "https://admin.example.com/accept-invitation#token=…")
        @Nullable String activationUrl) {
}
