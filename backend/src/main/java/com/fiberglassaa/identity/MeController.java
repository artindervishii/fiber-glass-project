package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.identity.api.AccessResponse;
import com.fiberglassaa.identity.api.MeResponse;
import com.fiberglassaa.identity.api.PreferencesRequest;
import com.fiberglassaa.identity.api.PreferencesResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me")
@Tag(name = "Me", description = "Profile and preferences of the signed-in employee.")
public class MeController {

    private final MeService me;
    private final AccessService access;

    public MeController(MeService me, AccessService access) {
        this.me = me;
        this.access = access;
    }

    @GetMapping
    @Operation(summary = "Get the own profile", description = "FORBIDDEN for accounts without an employee record.")
    public MeResponse getMyProfile() {
        return me.getMyProfile();
    }

    @GetMapping("/access")
    @Operation(summary = "Get my effective roles and permissions",
            description = "For showing or hiding UI (e.g. the admin dashboard); the server checks every request "
                    + "itself. Works for accounts without an employee record.")
    public AccessResponse getMyAccess() {
        return access.myAccess();
    }

    @PutMapping("/preferences")
    @Operation(summary = "Update language and notification preferences")
    public PreferencesResponse updateMyPreferences(@Valid @RequestBody PreferencesRequest request) {
        return me.updateMyPreferences(request);
    }
}
