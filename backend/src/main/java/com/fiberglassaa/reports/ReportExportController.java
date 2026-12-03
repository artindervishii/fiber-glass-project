package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportExportRequest;
import com.fiberglassaa.reports.api.ReportExportResponse;
import com.fiberglassaa.reports.api.ReportPreviewRequest;
import com.fiberglassaa.reports.api.ReportPreviewResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/reports")
@Tag(name = "Reports")
public class ReportExportController {

    @GetMapping("/definitions")
    @Operation(summary = "The report catalog", description = "Only reports the caller may run.")
    public List<ReportDefinitionResponse> listReportDefinitions() {
        throw ApiException.notImplemented();
    }

    @PostMapping("/preview")
    @Operation(summary = "Preview the first rows of a report",
            description = "Same checks and figures as the export. Not audited (nothing leaves the dashboard).")
    public ReportPreviewResponse previewReport(@Valid @RequestBody ReportPreviewRequest request) {
        throw ApiException.notImplemented();
    }

    @PostMapping("/exports")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Start an export (CSV, XLSX or PDF)",
            description = "Checks access and filters now, then generates the file in the background: poll "
                    + "GET /reports/exports/{exportId} until READY or FAILED. Audited (REPORT_EXPORTED).")
    public ReportExportResponse startReportExport(@Valid @RequestBody ReportExportRequest request) {
        throw ApiException.notImplemented();
    }

    @GetMapping("/exports")
    @Operation(summary = "My export history", description = "Newest first; files are kept 30 days.")
    public PageResponse<ReportExportResponse> listMyReportExports(@ParameterObject Pageable pageable) {
        throw ApiException.notImplemented();
    }

    @GetMapping("/exports/{exportId}")
    @Operation(summary = "One of my exports")
    public ReportExportResponse getMyReportExport(@PathVariable UUID exportId) {
        throw ApiException.notImplemented();
    }

    @GetMapping("/exports/{exportId}/file")
    @Operation(summary = "Download the file of one of my exports",
            description = "READY exports only (CONFLICT while running, NOT_FOUND after expiry). Every download is "
                    + "audited (REPORT_DOWNLOADED).")
    @ApiResponse(responseCode = "200", content = {
            @Content(mediaType = "text/csv", schema = @Schema(type = "string", format = "binary")),
            @Content(mediaType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    schema = @Schema(type = "string", format = "binary")),
            @Content(mediaType = "application/pdf", schema = @Schema(type = "string", format = "binary"))})
    public void downloadMyReportExport(@PathVariable UUID exportId, HttpServletResponse response) {
        throw ApiException.notImplemented();
    }

    @DeleteMapping("/exports/{exportId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete one of my exports and its file")
    public void deleteMyReportExport(@PathVariable UUID exportId) {
        throw ApiException.notImplemented();
    }
}
