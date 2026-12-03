package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

@Schema(description = "The latest invitation email of an employee account.")
public record InvitationResponse(
        InvitationStatus status,
        @Schema(description = "Where the invitation went.", example = "anna.weber@example.com") String sentTo,
        @Schema(example = "2026-12-03T08:00:00Z") Instant sentAt,
        @Schema(example = "2026-12-10T08:00:00Z") Instant expiresAt,
        @Nullable Instant acceptedAt,
        @Schema(description = "True once the mail server accepted the email. False while it is still being sent, "
                + "when sending failed, or when mail is not configured on the server (the link exists but no email "
                + "left); resend once mail works.")
        boolean delivered) {
}
