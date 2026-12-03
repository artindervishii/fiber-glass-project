package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.organization.api.CompanyLogoResponse;
import com.fiberglassaa.organization.api.CompanySettingsResponse;
import com.fiberglassaa.organization.api.UpdateCompanySettingsRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.io.IOException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping(ApiPaths.V1 + "/company-settings")
@Tag(name = "Company settings", description = "Company info and business policies. Requires settings.manage, except "
        + "loading the logo.")
public class CompanySettingsController {

    private final CompanySettingsAdminService settings;
    private final CompanyLogoService logos;

    public CompanySettingsController(CompanySettingsAdminService settings, CompanyLogoService logos) {
        this.settings = settings;
        this.logos = logos;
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

    @PutMapping(path = "/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload the company logo",
            description = "Part `file`: PNG or JPEG (no SVG), at most 1 MB, 256 to 2048 pixels on each side. Replaces "
                    + "the current logo; it appears on PDF exports. Errors: DOCUMENT_TOO_LARGE, "
                    + "DOCUMENT_TYPE_NOT_ALLOWED, VALIDATION_FAILED (file TOO_SMALL or TOO_LARGE in pixels). Requires "
                    + "settings.manage.")
    public CompanyLogoResponse uploadCompanyLogo(@RequestPart("file") MultipartFile file) throws IOException {
        return logos.upload(file.getBytes());
    }

    @DeleteMapping("/logo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove the company logo", description = "Requires settings.manage.")
    public void deleteCompanyLogo() {
        logos.delete();
    }

    @GetMapping("/logo")
    @Operation(summary = "Get the company logo", description = "The image for any signed-in dashboard user; NOT_FOUND "
            + "when there is none. Answers 304 to a matching If-None-Match.")
    public ResponseEntity<byte[]> getCompanyLogo(WebRequest request) {
        CompanyLogoService.Logo logo = logos.get();
        String etag = "\"" + logo.updatedAt().toEpochMilli() + "\"";
        if (request.checkNotModified(etag)) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED).eTag(etag).build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(logo.contentType()))
                .cacheControl(CacheControl.noCache().cachePrivate())
                .eTag(etag)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .body(logo.content());
    }
}
