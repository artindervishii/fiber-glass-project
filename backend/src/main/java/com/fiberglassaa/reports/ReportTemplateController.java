package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.reports.api.ReportTemplateRequest;
import com.fiberglassaa.reports.api.ReportTemplateResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/reports/templates")
@Tag(name = "Reports")
public class ReportTemplateController {

    private final ReportTemplateService templates;

    ReportTemplateController(ReportTemplateService templates) {
        this.templates = templates;
    }

    @GetMapping
    @Operation(summary = "My report templates",
            description = "Personal; only templates of reports the caller may run now. Sorted by name by default.")
    public PageResponse<ReportTemplateResponse> listMyReportTemplates(@ParameterObject Pageable pageable) {
        return templates.list(pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Save a report configuration as a template",
            description = "VALIDATION_FAILED with fieldErrors[name] NOT_ALLOWED when the caller already has a "
                    + "template of that name, fieldErrors[columns] INVALID for unknown or repeated columns. Filters "
                    + "are checked when the template is run.")
    public ReportTemplateResponse createReportTemplate(@Valid @RequestBody ReportTemplateRequest request) {
        return templates.create(request);
    }

    @GetMapping("/{templateId}")
    @Operation(summary = "One of my report templates")
    public ReportTemplateResponse getMyReportTemplate(@PathVariable UUID templateId) {
        return templates.get(templateId);
    }

    @PutMapping("/{templateId}")
    @Operation(summary = "Change one of my report templates",
            description = "Send the version read; CONFLICT when the template was saved in between.")
    public ReportTemplateResponse updateReportTemplate(@PathVariable UUID templateId,
                                                       @Valid @RequestBody ReportTemplateRequest request) {
        return templates.update(templateId, request);
    }

    @DeleteMapping("/{templateId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete one of my report templates")
    public void deleteReportTemplate(@PathVariable UUID templateId) {
        templates.delete(templateId);
    }
}
