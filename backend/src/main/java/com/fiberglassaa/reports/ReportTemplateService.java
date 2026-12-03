package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportParameters;
import com.fiberglassaa.reports.api.ReportTemplateRequest;
import com.fiberglassaa.reports.api.ReportTemplateResponse;
import java.time.Clock;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The signed-in user's saved report configurations ("Save as template"). Templates are personal (sharing is not
 * drawn); only templates of reports the user may run now are listed or usable. Filters are checked when the template
 * is run, like any export.
 */
@Service
class ReportTemplateService {

    private static final Set<String> SORTABLE = Set.of("name", "updatedAt", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by("name");
    private static final TypeReference<List<String>> COLUMN_LIST = new TypeReference<>() {
    };

    private final ReportTemplateRepository templates;
    private final ReportRunner runner;
    private final AccessScope accessScope;
    private final JsonMapper json;
    private final Clock clock;

    ReportTemplateService(ReportTemplateRepository templates, ReportRunner runner, AccessScope accessScope,
                          JsonMapper json, Clock clock) {
        this.templates = templates;
        this.runner = runner;
        this.accessScope = accessScope;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportTemplateResponse> list(Pageable pageable) {
        List<ReportKey> runnable = Arrays.stream(ReportKey.values()).filter(runner::canRun).toList();
        if (runnable.isEmpty()) {
            return PageResponse.of(Page.<ReportTemplate>empty(pageable), this::toResponse);
        }
        return PageResponse.of(templates.findByUserIdAndReportIn(accessScope.currentUserId(), runnable,
                Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT)), this::toResponse);
    }

    @Transactional(readOnly = true)
    public ReportTemplateResponse get(UUID templateId) {
        return toResponse(loadOwn(templateId));
    }

    @Transactional
    public ReportTemplateResponse create(ReportTemplateRequest request) {
        UUID userId = accessScope.currentUserId();
        ReportTemplate template = new ReportTemplate(userId, clock.instant());
        apply(template, request, null);
        return toResponse(templates.saveAndFlush(template));
    }

    /** CONFLICT when {@code version} is not the one stored (someone saved in between). */
    @Transactional
    public ReportTemplateResponse update(UUID templateId, ReportTemplateRequest request) {
        ReportTemplate template = loadOwn(templateId);
        if (request.version() == null) {
            throw ApiException.invalidField("version", FieldErrorCode.REQUIRED);
        }
        if (request.version() != template.getVersion()) {
            throw ApiException.conflict("The template was changed in the meantime.");
        }
        apply(template, request, template.getId());
        return toResponse(templates.saveAndFlush(template));
    }

    @Transactional
    public void delete(UUID templateId) {
        templates.delete(loadOwn(templateId));
    }

    private void apply(ReportTemplate template, ReportTemplateRequest request, @Nullable UUID existingId) {
        if (!runner.canRun(request.report())) {
            throw ApiException.forbidden();
        }
        List<String> columns = ReportLayout.validColumns(request.report(), request.columns());
        String name = request.name().strip();
        if (templates.nameTaken(template.getUserId(), name, existingId)) {
            throw ApiException.invalidField("name", FieldErrorCode.NOT_ALLOWED);
        }
        template.update(name, request.report(), request.format(), json.writeValueAsString(request.parameters()),
                columns == null ? null : json.writeValueAsString(columns), Boolean.TRUE.equals(request.includeTotals()),
                clock.instant());
    }

    private ReportTemplate loadOwn(UUID templateId) {
        ReportTemplate template = templates.findByIdAndUserId(templateId, accessScope.currentUserId())
                .orElseThrow(() -> ApiException.notFound("Template not found."));
        if (!runner.canRun(template.getReport())) {
            throw ApiException.notFound("Template not found.");
        }
        return template;
    }

    private ReportTemplateResponse toResponse(ReportTemplate template) {
        return new ReportTemplateResponse(template.getId(), template.getName(), template.getReport(),
                template.getFormat(), json.readValue(template.getParameters(), ReportParameters.class),
                template.getColumns() == null ? null : json.readValue(template.getColumns(), COLUMN_LIST),
                template.isIncludeTotals(), template.getCreatedAt(), template.getUpdatedAt(), template.getVersion());
    }
}
