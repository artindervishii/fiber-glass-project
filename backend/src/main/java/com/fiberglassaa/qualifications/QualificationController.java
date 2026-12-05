package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.qualifications.QualificationService.ListQuery;
import com.fiberglassaa.qualifications.api.QualificationListResponse;
import com.fiberglassaa.qualifications.api.QualificationMatrixResponse;
import com.fiberglassaa.qualifications.api.QualificationRequest;
import com.fiberglassaa.qualifications.api.QualificationResponse;
import com.fiberglassaa.qualifications.api.QualificationStatus;
import com.fiberglassaa.qualifications.api.QualificationSummaryResponse;
import com.fiberglassaa.reports.TableExports;
import com.fiberglassaa.reports.api.ReportFormat;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Qualifications")
public class QualificationController {

    private final QualificationService qualifications;
    private final TableExports exports;

    QualificationController(QualificationService qualifications, TableExports exports) {
        this.qualifications = qualifications;
        this.exports = exports;
    }

    @GetMapping("/qualifications")
    @Operation(summary = "List qualification records",
            description = "Records of employees in the caller's scope (qualifications.read team or all; managers also "
                    + "everyone they read with employees.read). Filters: employeeId, teamId, typeId, status, q (name, "
                    + "employee number, type, certificate number, issuer). Sort: expiresOn (default, ascending, no "
                    + "expiry last), employee, type.")
    public PageResponse<QualificationResponse> listQualifications(
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable UUID typeId,
            @RequestParam(required = false) @Nullable QualificationStatus status,
            @RequestParam(required = false) @Nullable @Size(max = 100) String q,
            @ParameterObject Pageable pageable) {
        return qualifications.list(new ListQuery(employeeId, teamId, typeId, status, q), pageable);
    }

    @GetMapping("/qualifications/export")
    @Operation(summary = "Export qualification records as CSV or XLSX",
            description = "The list's records with its filters and sort, all of them, as a download. "
                    + "qualifications.manage or qualifications.read with ALL scope (FORBIDDEN otherwise); format CSV "
                    + "(default) or XLSX (VALIDATION_FAILED format INVALID for PDF). No notes. Audited.")
    @ApiResponse(responseCode = "200", content = {
            @Content(mediaType = "text/csv", schema = @Schema(type = "string")),
            @Content(mediaType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    schema = @Schema(type = "string", format = "binary"))})
    public void exportQualifications(
            @RequestParam(required = false) @Nullable UUID employeeId,
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable UUID typeId,
            @RequestParam(required = false) @Nullable QualificationStatus status,
            @RequestParam(required = false) @Nullable @Size(max = 100) String q,
            @Parameter(schema = @Schema(type = "string", allowableValues = {"CSV", "XLSX"}, defaultValue = "CSV"))
            @RequestParam(defaultValue = "CSV") ReportFormat format,
            @Parameter(description = "Like the list: expiresOn (default), employee, type; e.g. employee,asc.")
            @RequestParam(name = "sort", required = false) @Nullable String sort,
            HttpServletResponse response) throws IOException {
        TableExports.Table table = qualifications.export(new ListQuery(employeeId, teamId, typeId, status, q),
                sortOf(sort), format);
        exports.send(table, response);
    }

    @GetMapping("/qualifications/summary")
    @Operation(summary = "Counts by status",
            description = "For each active employee in scope and each active type, the current record (latest "
                    + "expiry) counts once. Optional teamId.")
    public QualificationSummaryResponse getQualificationSummary(@RequestParam(required = false) @Nullable UUID teamId) {
        return qualifications.summary(teamId);
    }

    @GetMapping("/qualifications/matrix")
    @Operation(summary = "Employees × qualification types",
            description = "A page of active employees in scope, by name (q searches name, number and email), with one "
                    + "cell per type they have a record of. types lists the active types with records in scope, or "
                    + "every active type with allTypes=true.")
    public QualificationMatrixResponse getQualificationMatrix(
            @RequestParam(required = false) @Nullable UUID teamId,
            @RequestParam(required = false) @Nullable @Size(max = 100) String q,
            @RequestParam(defaultValue = "false") boolean allTypes,
            @ParameterObject Pageable pageable) {
        return qualifications.matrix(teamId, q, allTypes, pageable);
    }

    @GetMapping("/employees/{employeeId}/qualifications")
    @Operation(summary = "One employee's qualifications",
            description = "Expired first, then expiring soon, then valid. NOT_FOUND for an unknown employee, FORBIDDEN "
                    + "outside the caller's scope.")
    public QualificationListResponse listEmployeeQualifications(@PathVariable UUID employeeId) {
        return qualifications.ofEmployeeChecked(employeeId);
    }

    @PostMapping("/employees/{employeeId}/qualifications")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a qualification to an employee",
            description = "qualifications.manage and employees.read for the employee. documentId: a QUALIFICATION "
                    + "document of this employee (VALIDATION_FAILED documentId INVALID otherwise). The server never "
                    + "fills in an expiry date.")
    public QualificationResponse createQualification(@PathVariable UUID employeeId,
                                                     @Valid @RequestBody QualificationRequest request) {
        return qualifications.create(employeeId, request);
    }

    @PutMapping("/qualifications/{qualificationId}")
    @Operation(summary = "Update a qualification",
            description = "qualifications.manage; version required. A changed expiry date resets its reminders.")
    public QualificationResponse updateQualification(@PathVariable UUID qualificationId,
                                                     @Valid @RequestBody QualificationRequest request) {
        return qualifications.update(qualificationId, request);
    }

    @DeleteMapping("/qualifications/{qualificationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a qualification",
            description = "qualifications.manage. The certificate stays in the employee's documents.")
    public void deleteQualification(@PathVariable UUID qualificationId) {
        qualifications.delete(qualificationId);
    }

    /** "property" or "property,asc|desc"; the service checks the property. */
    private static Sort sortOf(@Nullable String sort) {
        if (sort == null || sort.isBlank()) {
            return Sort.unsorted();
        }
        String[] parts = sort.split(",", 2);
        if (parts[0].isBlank()) {
            throw ApiException.invalidField("sort", FieldErrorCode.NOT_ALLOWED);
        }
        boolean descending = parts.length == 2 && parts[1].strip().equalsIgnoreCase("desc");
        Sort.Order order = new Sort.Order(descending ? Sort.Direction.DESC : Sort.Direction.ASC, parts[0].strip());
        return Sort.by(order);
    }
}
