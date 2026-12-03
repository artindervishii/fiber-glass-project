package com.fiberglassaa.documents;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.documents.api.DocumentCategory;
import com.fiberglassaa.documents.api.EmployeeDocumentResponse;
import com.fiberglassaa.documents.api.LinkedLeaveRequest;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.leave.LeaveDirectory;
import com.fiberglassaa.leave.LeaveDirectory.LeaveRequestInfo;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * An employee's documents for the dashboard's Documents tab: metadata only, never content. Callers who read the
 * employee but may not open their documents (no documents.medical.read in scope) see restricted entries, as a
 * supervisor sees a certificate on a sick leave request. Every listing is audited. HR adds documents to the file.
 */
@Service
class EmployeeDocumentService {

    private static final Set<String> SORTABLE = Set.of("uploadedAt", "category");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "uploadedAt");

    private final DocumentRepository documents;
    private final DocumentService documentService;
    private final EmployeeDirectory employees;
    private final LeaveDirectory leave;
    private final AccessScope accessScope;
    private final AuditService audit;

    EmployeeDocumentService(DocumentRepository documents, DocumentService documentService,
                            EmployeeDirectory employees, LeaveDirectory leave, AccessScope accessScope,
                            AuditService audit) {
        this.documents = documents;
        this.documentService = documentService;
        this.employees = employees;
        this.leave = leave;
        this.accessScope = accessScope;
        this.audit = audit;
    }

    /** FORBIDDEN unless the caller reads the employee (employees.read) or may open their documents. */
    @Transactional(readOnly = true)
    public PageResponse<EmployeeDocumentResponse> list(UUID employeeId, Pageable pageable) {
        requireEmployee(employeeId);
        boolean mayOpen = documentService.callerMayOpenDocumentsOf(employeeId);
        if (!mayOpen) {
            accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        }
        Page<Document> page = documents.findByOwnerEmployeeId(employeeId,
                Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT));
        audit.recordAccess("EMPLOYEE_DOCUMENTS_LISTED", "EMPLOYEE", employeeId, employeeId,
                Map.of("count", page.getNumberOfElements(), "access", mayOpen ? "FULL" : "RESTRICTED"));
        if (!mayOpen) {
            return PageResponse.of(page, document -> new EmployeeDocumentResponse(document.getId(),
                    document.getCategory(), document.getUploadedAt(), true, null, null, null, null, null));
        }
        List<Document> shown = page.getContent();
        Map<UUID, String> uploaders = employees.actorNames(
                shown.stream().map(Document::getUploadedByUserId).distinct().toList());
        Map<UUID, LeaveRequestInfo> requests = leave.byAttachedDocuments(
                shown.stream().map(Document::getId).toList());
        return PageResponse.of(page, document -> full(document, uploaders.get(document.getUploadedByUserId()),
                requests.get(document.getId())));
    }

    /** HR adds a document to the employee's file; see {@link DocumentService#uploadFor}. */
    @Transactional
    public EmployeeDocumentResponse upload(UUID employeeId, MultipartFile file, DocumentCategory category) {
        requireEmployee(employeeId);
        Document document = documentService.uploadFor(employeeId, file, category);
        return full(document, employees.actorNames(List.of(document.getUploadedByUserId()))
                .get(document.getUploadedByUserId()), null);
    }

    private void requireEmployee(UUID employeeId) {
        if (!employees.exists(employeeId)) {
            throw ApiException.notFound("Employee not found.");
        }
    }

    private static EmployeeDocumentResponse full(Document document, @Nullable String uploadedBy,
                                                 @Nullable LeaveRequestInfo request) {
        LinkedLeaveRequest linked = request == null ? null : new LinkedLeaveRequest(request.id(), request.type(),
                request.startDate(), request.endDate(), request.status());
        return new EmployeeDocumentResponse(document.getId(), document.getCategory(), document.getUploadedAt(), false,
                document.getFileName(), document.getContentType(), document.getSizeBytes(), uploadedBy, linked);
    }
}
