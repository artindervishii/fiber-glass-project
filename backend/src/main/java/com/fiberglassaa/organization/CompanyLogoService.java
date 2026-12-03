package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.api.CompanyLogoResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The company logo on PDF exports and in the dashboard. Uploading and removing it needs settings.manage; any
 * signed-in dashboard user may load it.
 */
@Service
public class CompanyLogoService {

    /** The image as stored. */
    public record Logo(byte[] content, String contentType, Instant updatedAt) {
    }

    private final CompanyLogoRepository logos;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    CompanyLogoService(CompanyLogoRepository logos, AccessScope accessScope, AuditService audit, Clock clock) {
        this.logos = logos;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    /** PNG or JPEG, at most 1 MB, 256 to 2048 pixels on each side; replaces the current logo. */
    @Transactional
    public CompanyLogoResponse upload(byte[] content) {
        accessScope.require(GlobalPermission.SETTINGS_MANAGE);
        LogoImages.Checked image = LogoImages.check(content);
        Instant now = clock.instant();
        Optional<CompanyLogo> current = logos.findById(CompanyLogo.ID);
        CompanyLogo logo = current.orElseGet(() -> new CompanyLogo(image, accessScope.currentUserId(), now));
        if (current.isPresent()) {
            logo.replace(image, accessScope.currentUserId(), now);
        }
        logos.saveAndFlush(logo);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("contentType", image.contentType());
        details.put("width", image.width());
        details.put("height", image.height());
        details.put("sizeBytes", image.content().length);
        audit.record("COMPANY_LOGO_UPDATED", "COMPANY_SETTINGS", null, null, details);
        return new CompanyLogoResponse(image.contentType(), image.width(), image.height(), image.content().length,
                now);
    }

    @Transactional
    public void delete() {
        accessScope.require(GlobalPermission.SETTINGS_MANAGE);
        if (logos.existsById(CompanyLogo.ID)) {
            logos.deleteById(CompanyLogo.ID);
            audit.record("COMPANY_LOGO_REMOVED", "COMPANY_SETTINGS", null, null, Map.of());
        }
    }

    /** The logo for a signed-in user; NOT_FOUND when there is none. */
    @Transactional(readOnly = true)
    public Logo get() {
        return current().orElseThrow(() -> ApiException.notFound("No company logo."));
    }

    /** The logo, if any, for documents the system produces (PDF exports). No permission check. */
    @Transactional(readOnly = true)
    public Optional<Logo> current() {
        return logos.findById(CompanyLogo.ID)
                .map(logo -> new Logo(logo.getContent(), logo.getContentType(), logo.getUpdatedAt()));
    }

    @Transactional(readOnly = true)
    public Optional<CompanyLogoResponse> details() {
        return logos.findDetails();
    }
}
