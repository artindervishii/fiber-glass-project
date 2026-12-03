package com.fiberglassaa.auth.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** One signed-in session of the current user: a sign-in on one device or browser. No IP address or location. */
public record SignInSessionResponse(
        @Schema(description = "Session ID; the `sid` claim of its access tokens.") UUID id,
        ClientType clientType,
        @Schema(description = "As the app or browser named itself at sign-in.", example = "Firefox on Windows")
        @Nullable String deviceName,
        @Schema(description = "When this sign-in happened.", example = "2026-12-01T07:12:00Z") Instant signedInAt,
        @Schema(description = "Last time the session renewed its tokens: the app when it is opened, the dashboard "
                + "every few minutes while it is open.", example = "2026-12-03T09:40:00Z") Instant lastActiveAt,
        @Schema(description = "The session making this request.") boolean current) {
}
