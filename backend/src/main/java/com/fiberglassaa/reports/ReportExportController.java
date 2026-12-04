package com.fiberglassaa.reports;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.reports.api.ReportApprovalWeeks;
import com.fiberglassaa.reports.api.ReportApprovalWeeksRequest;
import com.fiberglassaa.reports.api.ReportDefinitionResponse;
import com.fiberglassaa.reports.api.ReportExportRequest;
import com.fiberglassaa.reports.api.ReportExportResponse;
import com.fiberglassaa.reports.api.ReportKey;
import com.fiberglassaa.reports.api.ReportPreviewRequest;
import com.fiberglassaa.reports.api.ReportPreviewResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/reports")
@Tag(name = "Reports")
public class ReportExportController {

    private final ReportExportService exports;

    ReportExportController(ReportExportService exports) {
        this.exports = exports;
    }

    @GetMapping("/definitions")
    @Operation(summary = "The report catalog", description = "Only reports the caller may run.")
    public List<ReportDefinitionResponse> listReportDefinitions() {
        return exports.definitions();
    }

    @PostMapping("/preview")
    @Operation(summary = "Preview the first rows of a report",
            description = "Same checks and figures as the export, plus `summary`: totals over the whole report for "
                    + "the preview's tiles (employees, teams, the sum of each minutes and days column, rows per "
                    + "status value), and for MONTHLY_TIMESHEETS and PAYROLL_PREPARATION `approvalWeeks`. Not "
                    + "audited (nothing leaves the dashboard).")
    public ReportPreviewResponse previewReport(@Valid @RequestBody ReportPreviewRequest request) {
        return exports.preview(request);
    }

    @PostMapping("/approval-weeks")
    @Operation(summary = "Weeks of a report's period and the approval option",
            description = "For the export settings of MONTHLY_TIMESHEETS and PAYROLL_PREPARATION (report NOT_ALLOWED "
                    + "for others): every ISO week of the period with its review status over the report's employees, "
                    + "and how many of its timesheets parameters.approval includes. The same checks as the report, "
                    + "without running it. Not audited.")
    public ReportApprovalWeeks listReportApprovalWeeks(@Valid @RequestBody ReportApprovalWeeksRequest request) {
        return exports.approvalWeeks(request);
    }

    @PostMapping("/exports")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Start an export (CSV, XLSX or PDF)",
            description = "Checks access and filters now, then generates the file in the background: poll "
                    + "GET /reports/exports/{exportId} until READY or FAILED. Audited (REPORT_EXPORTED).")
    public ReportExportResponse startReportExport(@Valid @RequestBody ReportExportRequest request) {
        return exports.start(request);
    }

    @GetMapping("/exports")
    @Operation(summary = "My export history", description = "Newest first; files are kept 30 days.")
    public PageResponse<ReportExportResponse> listMyReportExports(
            @Parameter(description = "Only exports of this report.") @RequestParam(required = false) ReportKey report,
            @Parameter(description = "File name contains (case ignored).")
            @RequestParam(required = false) String search,
            @ParameterObject Pageable pageable) {
        return exports.list(report, search, pageable);
    }

    @PostMapping("/exports/{exportId}/cancel")
    @Operation(summary = "Cancel one of my exports while it is queued or running",
            description = "It becomes CANCELLED and gets no file; a running export stops after its current page of "
                    + "rows. CONFLICT once it has finished. Audited (REPORT_EXPORT_CANCELLED).")
    public ReportExportResponse cancelMyReportExport(@PathVariable UUID exportId) {
        return exports.cancel(exportId);
    }

    @GetMapping("/exports/{exportId}")
    @Operation(summary = "One of my exports")
    public ReportExportResponse getMyReportExport(@PathVariable UUID exportId) {
        return exports.get(exportId);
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
    public void downloadMyReportExport(@PathVariable UUID exportId, HttpServletResponse response)
            throws IOException {
        ReportExportService.Download file = exports.download(exportId);
        response.setContentType(file.contentType());
        response.setContentLengthLong(file.sizeBytes());
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(file.fileName(), StandardCharsets.UTF_8).build().toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
        Files.copy(file.path(), response.getOutputStream());
    }

    @DeleteMapping("/exports/{exportId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete one of my exports and its file")
    public void deleteMyReportExport(@PathVariable UUID exportId) {
        exports.delete(exportId);
    }
}
