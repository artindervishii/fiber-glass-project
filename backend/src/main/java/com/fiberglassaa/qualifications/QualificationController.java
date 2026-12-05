package com.fiberglassaa.qualifications;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.qualifications.QualificationService.ListQuery;
import com.fiberglassaa.qualifications.api.QualificationListResponse;
import com.fiberglassaa.qualifications.api.QualificationMatrixResponse;
import com.fiberglassaa.qualifications.api.QualificationRequest;
import com.fiberglassaa.qualifications.api.QualificationResponse;
import com.fiberglassaa.qualifications.api.QualificationStatus;
import com.fiberglassaa.qualifications.api.QualificationSummaryResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1)
@Tag(name = "Qualifications")
public class QualificationController {

    private final QualificationService qualifications;

    QualificationController(QualificationService qualifications) {
        this.qualifications = qualifications;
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
}
