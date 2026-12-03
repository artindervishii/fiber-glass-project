package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;

@Schema(description = "One-time recovery codes, shown once. Each works once instead of an authenticator code; "
        + "generating new ones invalidates the old ones.")
public record RecoveryCodesResponse(
        @Schema(example = "[\"7KQ4M-X2PRT\", \"H8WZN-3CDJF\"]") List<String> recoveryCodes,
        Instant generatedAt) {
}
