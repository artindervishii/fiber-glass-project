package com.fiberglassaa.documents;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.documents.api.EmployeeDocumentResponse;
import com.fiberglassaa.identity.EmployeeDirectory;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * An employee's documents for the dashboard's Documents tab: metadata only, never content. Callers who read the
 * employee but may not open their documents (no documents.medical.read in scope) see restricted entries, as a
 * supervisor sees a certificate on a sick leave request. Every listing is audited.
 */
@Service
class EmployeeDocumentService {

    private static final Set<String> SORTABLE = Set.of("uploadedAt", "category");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "uploadedAt");

    private final DocumentRepository documents;
    private final DocumentService documentService;
    private final EmployeeDirectory employees;
    private final AccessScope accessScope;
    private final AuditService audit;

    EmployeeDocumentService(DocumentRepository documents, DocumentService documentService,
                            EmployeeDirectory employees, AccessScope accessScope, AuditService audit) {
        this.documents = documents;
        this.documentService = documentService;
        this.employees = employees;
        this.accessScope = accessScope;
        this.audit = audit;
    }

    /** FORBIDDEN unless the caller reads the employee (employees.read) or may open their documents. */
    @Transactional(readOnly = true)
    public PageResponse<EmployeeDocumentResponse> list(UUID employeeId, Pageable pageable) {
        if (!employees.exists(employeeId)) {
            throw ApiException.notFound("Employee not found.");
        }
        boolean mayOpen = documentService.callerMayOpenDocumentsOf(employeeId);
        if (!mayOpen) {
            accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        }
        Page<Document> page = documents.findByOwnerEmployeeId(employeeId,
                Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT));
        audit.recordAccess("EMPLOYEE_DOCUMENTS_LISTED", "EMPLOYEE", employeeId, employeeId,
                Map.of("count", page.getNumberOfElements(), "access", mayOpen ? "FULL" : "RESTRICTED"));
        return PageResponse.of(page, document -> mayOpen
                ? new EmployeeDocumentResponse(document.getId(), document.getCategory(), document.getUploadedAt(),
                        false, document.getFileName(), document.getContentType(), document.getSizeBytes())
                : new EmployeeDocumentResponse(document.getId(), document.getCategory(), document.getUploadedAt(),
                        true, null, null, null));
    }
}
