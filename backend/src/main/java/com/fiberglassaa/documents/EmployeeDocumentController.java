package com.fiberglassaa.documents;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.documents.api.EmployeeDocumentResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Documents")
public class EmployeeDocumentController {

    private final EmployeeDocumentService documents;

    EmployeeDocumentController(EmployeeDocumentService documents) {
        this.documents = documents;
    }

    @GetMapping(ApiPaths.V1 + "/employees/{employeeId}/documents")
    @Operation(summary = "An employee's documents (metadata only)",
            description = "Needs employees.read or documents.medical.read in scope. Without documents.medical.read "
                    + "entries are restricted: category and date only, and GET /documents/{id}/content stays closed. "
                    + "Newest first by default; every call is audited (EMPLOYEE_DOCUMENTS_LISTED).")
    public PageResponse<EmployeeDocumentResponse> listEmployeeDocuments(@PathVariable UUID employeeId,
                                                                        @ParameterObject Pageable pageable) {
        return documents.list(employeeId, pageable);
    }
}
