package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.organization.api.CompanySettingsResponse;
import com.fiberglassaa.organization.api.UpdateCompanySettingsRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/company-settings")
@Tag(name = "Company settings", description = "Company info and business policies. Requires settings.manage.")
public class CompanySettingsController {

    private final CompanySettingsAdminService settings;

    public CompanySettingsController(CompanySettingsAdminService settings) {
        this.settings = settings;
    }

    @GetMapping
    @Operation(summary = "Get company settings and policies")
    public CompanySettingsResponse getCompanySettings() {
        return settings.get();
    }

    @PutMapping
    @Operation(summary = "Update company settings and policies")
    public CompanySettingsResponse updateCompanySettings(@Valid @RequestBody UpdateCompanySettingsRequest request) {
        return settings.update(request);
    }
}
