package com.fiberglassaa.documents;

import com.fiberglassaa.common.api.ApiPaths;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.documents.api.DocumentCategory;
import com.fiberglassaa.documents.api.EmployeeDocumentResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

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

    @PostMapping(path = ApiPaths.V1 + "/employees/{employeeId}/documents",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a document to an employee's file",
            description = "HR: needs employees.manage and documents.medical.read for the employee. Parts `file` "
                    + "(JPEG, PNG, HEIC or PDF, at most 10 MB) and `category`. Like every document it opens only for "
                    + "the employee and HR (documents.medical.read); others see a restricted entry. Errors: "
                    + "DOCUMENT_TOO_LARGE, DOCUMENT_TYPE_NOT_ALLOWED.")
    public EmployeeDocumentResponse uploadEmployeeDocument(@PathVariable UUID employeeId,
                                                           @RequestPart("file") MultipartFile file,
                                                           @RequestParam("category") DocumentCategory category) {
        return documents.upload(employeeId, file, category);
    }
}
