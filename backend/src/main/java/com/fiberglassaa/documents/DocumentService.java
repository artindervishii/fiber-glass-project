package com.fiberglassaa.documents;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.documents.DocumentStorage.StoredFile;
import com.fiberglassaa.documents.api.DocumentCategory;
import com.fiberglassaa.documents.api.DocumentResponse;
import com.fiberglassaa.organization.CompanySettingsService;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.time.Clock;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Uploads and downloads of documents (medical certificates and other leave attachments).
 * A document can be opened by its owner and by reviewers with {@code documents.medical.read.*} in scope;
 * for everyone else it doesn't exist (404). Every opening and every refused attempt is audited.
 * File names supplied by users and document content are never logged.
 */
@Service
public class DocumentService {

    private final DocumentRepository documents;
    private final DocumentStorage storage;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final CompanySettingsService companySettings;
    private final AuditService audit;
    private final Clock clock;

    public DocumentService(DocumentRepository documents, DocumentStorage storage, AccessScope accessScope,
                           CurrentUserProvider currentUser, CompanySettingsService companySettings,
                           AuditService audit, Clock clock) {
        this.documents = documents;
        this.storage = storage;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.companySettings = companySettings;
        this.audit = audit;
        this.clock = clock;
    }

    /** Content of a document the caller may open, with the metadata for the response headers. */
    public record DocumentContent(DocumentResponse metadata, Path file) {
    }

    /** Categories the employee uploads from the app; HR adds the others to the employee's file. */
    private static final Set<DocumentCategory> SELF_CATEGORIES =
            Set.of(DocumentCategory.MEDICAL_CERTIFICATE, DocumentCategory.OTHER);

    /**
     * Stores an upload of the caller (MEDICAL_CERTIFICATE or OTHER). The type is decided by the file's first bytes
     * (JPEG, PNG, HEIC, PDF); the size limit is the company's certificate limit and is enforced while streaming to
     * disk.
     */
    @Transactional
    public DocumentResponse upload(MultipartFile file, DocumentCategory category) {
        UUID me = accessScope.requireSelf(GlobalPermission.DOCUMENTS_UPLOAD);
        if (!SELF_CATEGORIES.contains(category)) {
            throw ApiException.invalidField("category", FieldErrorCode.NOT_ALLOWED);
        }
        return toResponse(store(me, file, category));
    }

    /**
     * HR adds a document to an employee's file. Needs employees.manage and documents.medical.read for the employee,
     * so whoever adds a document can also open it; same types and size limit as the app's uploads.
     */
    @Transactional
    public Document uploadFor(UUID employeeId, MultipartFile file, DocumentCategory category) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        accessScope.require(ScopedPermission.DOCUMENTS_MEDICAL_READ, employeeId);
        return store(employeeId, file, category);
    }

    private Document store(UUID ownerEmployeeId, MultipartFile file, DocumentCategory category) {
        long maxBytes = companySettings.leavePolicy().sickCertificateMaxBytes();
        if (file.isEmpty()) {
            throw ApiException.invalidField("file", FieldErrorCode.REQUIRED);
        }
        if (file.getSize() > maxBytes) {
            throw new ApiException(ErrorCode.DOCUMENT_TOO_LARGE);
        }
        if (!FileTypeDetector.acceptableDeclaredType(file.getContentType())) {
            throw new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "Declared content type is not allowed.");
        }
        String contentType;
        StoredFile stored;
        try (InputStream in = file.getInputStream()) {
            byte[] header = in.readNBytes(FileTypeDetector.HEADER_BYTES);
            contentType = FileTypeDetector.detect(header).orElseThrow(() ->
                    new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "The file content is not an allowed type."));
            stored = storage.store(header, in, maxBytes);
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not read an upload", ex);
        }
        removeFileOnRollback(stored.key());
        Document document = documents.save(new Document(ownerEmployeeId, category,
                DocumentFileNames.safe(file.getOriginalFilename(), contentType), contentType, stored.sizeBytes(),
                stored.sha256(), stored.key(), accessScope.currentUserId(), clock.instant()));
        audit.record("DOCUMENT_UPLOADED", "DOCUMENT", document.getId(), ownerEmployeeId,
                Map.of("category", category, "contentType", contentType, "sizeBytes", stored.sizeBytes()));
        return document;
    }

    /** The document for download, or NOT_FOUND when it doesn't exist or the caller may not open it. */
    @Transactional(readOnly = true)
    public DocumentContent content(UUID documentId) {
        Document document = documents.findById(documentId).orElseThrow(DocumentService::notFound);
        boolean owner = isCaller(document.getOwnerEmployeeId());
        if (!owner && !accessScope.can(ScopedPermission.DOCUMENTS_MEDICAL_READ, document.getOwnerEmployeeId())) {
            audit.recordAccess("DOCUMENT_ACCESS_DENIED", "DOCUMENT", documentId, document.getOwnerEmployeeId(),
                    Map.of("category", document.getCategory()));
            throw notFound();
        }
        Path file = storage.existingFile(document.getStorageKey());
        audit.recordAccess("DOCUMENT_VIEWED", "DOCUMENT", documentId, document.getOwnerEmployeeId(),
                Map.of("category", document.getCategory(), "access", owner ? "OWNER" : "REVIEWER"));
        return new DocumentContent(toResponse(document), file);
    }

    /** Metadata of the given documents; unknown IDs are left out. No access checks: callers decide. */
    @Transactional(readOnly = true)
    public Map<UUID, DocumentResponse> describe(Collection<UUID> documentIds) {
        Map<UUID, DocumentResponse> result = new HashMap<>();
        if (!documentIds.isEmpty()) {
            documents.findAllByIdIn(Set.copyOf(documentIds)).forEach(doc -> result.put(doc.getId(), toResponse(doc)));
        }
        return result;
    }

    /**
     * VALIDATION_FAILED on {@code field} (NOT_ALLOWED) unless every document exists and belongs to the
     * employee. Unknown and foreign documents look the same, so nothing leaks.
     */
    @Transactional(readOnly = true)
    public void requireOwnedBy(UUID employeeId, Collection<UUID> documentIds, String field) {
        if (documentIds.isEmpty()) {
            return;
        }
        Set<UUID> wanted = Set.copyOf(documentIds);
        List<Document> found = documents.findAllByIdIn(wanted);
        if (found.size() != wanted.size() || found.stream().anyMatch(doc -> !doc.getOwnerEmployeeId().equals(employeeId))) {
            throw ApiException.invalidField(field, FieldErrorCode.NOT_ALLOWED);
        }
    }

    /** Whether the document exists, belongs to the employee and is of the category. No access checks. */
    @Transactional(readOnly = true)
    public boolean isOwnedWithCategory(UUID employeeId, UUID documentId, DocumentCategory category) {
        return documents.findById(documentId)
                .filter(doc -> doc.getOwnerEmployeeId().equals(employeeId) && doc.getCategory() == category)
                .isPresent();
    }

    /** Whether the caller may open documents owned by the employee (owner, or medical read in scope). */
    public boolean callerMayOpenDocumentsOf(UUID ownerEmployeeId) {
        return isCaller(ownerEmployeeId) || accessScope.can(ScopedPermission.DOCUMENTS_MEDICAL_READ, ownerEmployeeId);
    }

    private boolean isCaller(UUID employeeId) {
        return employeeId.equals(currentUser.current().employeeId());
    }

    private void removeFileOnRollback(String key) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    storage.delete(key);
                }
            }
        });
    }

    static DocumentResponse toResponse(Document document) {
        return new DocumentResponse(document.getId(), document.getFileName(), document.getContentType(),
                document.getSizeBytes(), document.getCategory(), document.getUploadedAt());
    }

    private static ApiException notFound() {
        return ApiException.notFound("Document not found.");
    }
}
