package com.fiberglassaa.auth;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.identity.MfaService;
import com.fiberglassaa.identity.api.MfaCodeRequest;
import com.fiberglassaa.identity.api.MfaSetupResponse;
import com.fiberglassaa.identity.api.MfaStatusResponse;
import com.fiberglassaa.identity.api.RecoveryCodesResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * The signed-in account's own two-step sign-in. Under /auth so it stays reachable while the account must still
 * set it up (or change its password).
 */
@RestController
@RequestMapping(ApiPaths.V1 + "/auth/mfa")
@Tag(name = "Two-step sign-in", description = "Authenticator-app codes (TOTP, RFC 6238) for dashboard sign-ins.")
public class MfaController {

    private final MfaService mfa;

    public MfaController(MfaService mfa) {
        this.mfa = mfa;
    }

    @GetMapping
    @Operation(summary = "My two-step sign-in status")
    public MfaStatusResponse getMyMfaStatus() {
        return mfa.myStatus();
    }

    @PostMapping("/setup")
    @Operation(summary = "Start setting up an authenticator",
            description = "Returns a new secret and its otpauth URI. CONFLICT when two-step sign-in is already on "
                    + "(turn it off or have an admin reset it first).")
    public MfaSetupResponse startMyMfaSetup() {
        return mfa.startMySetup();
    }

    @PostMapping("/setup/confirm")
    @Operation(summary = "Confirm the authenticator with a current code",
            description = "Turns two-step sign-in on and returns the recovery codes once. A wrong code is "
                    + "VALIDATION_FAILED with fieldErrors[code]. Refresh the session afterwards to lift a "
                    + "mfaSetupRequired restriction.")
    public RecoveryCodesResponse confirmMyMfaSetup(@Valid @RequestBody MfaCodeRequest request) {
        return mfa.confirmMySetup(request.code());
    }

    @PostMapping("/recovery-codes")
    @Operation(summary = "Replace my recovery codes", description = "Needs a current authenticator code.")
    public RecoveryCodesResponse regenerateMyRecoveryCodes(@Valid @RequestBody MfaCodeRequest request) {
        return mfa.regenerateMyRecoveryCodes(request.code());
    }

    @PostMapping("/disable")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Turn my two-step sign-in off",
            description = "Needs a current authenticator code. FORBIDDEN while the company policy requires it for "
                    + "this account.")
    public void disableMyMfa(@Valid @RequestBody MfaCodeRequest request) {
        mfa.disableMine(request.code());
    }
}
