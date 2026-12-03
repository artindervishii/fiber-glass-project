package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "A new authenticator secret, waiting for confirmation. The client draws the QR code from "
        + "otpauthUri; secret is shown for manual entry. Starting a new setup replaces an unconfirmed one.")
public record MfaSetupResponse(
        @Schema(description = "Base32, no padding.", example = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP") String secret,
        @Schema(example = "otpauth://totp/fiberglass-aa:anna.weber%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=fiberglass-aa&algorithm=SHA1&digits=6&period=30")
        String otpauthUri,
        @Schema(example = "fiberglass-aa") String issuer,
        @Schema(description = "Shown in the authenticator app.", example = "anna.weber@example.com") String accountName,
        @Schema(allowableValues = {"SHA1"}, example = "SHA1") String algorithm,
        @Schema(example = "6") int digits,
        @Schema(example = "30") int periodSeconds) {
}
