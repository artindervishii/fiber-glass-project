package com.fiberglassaa.briefings;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.briefings.api.BriefingAttachmentResponse;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.documents.StoredFiles;
import com.fiberglassaa.documents.StoredFiles.StoredUpload;
import java.nio.file.Path;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * PDFs of briefings in document storage (outside any web root). Callers check access first; every upload and
 * every download is audited.
 */
@Component
class BriefingFiles {

    /** A briefing's PDF for download. */
    record AttachmentFile(String fileName, String contentType, long sizeBytes, Path file) {
    }

    private final BriefingAttachmentRepository attachments;
    private final StoredFiles files;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    BriefingFiles(BriefingAttachmentRepository attachments, StoredFiles files, AccessScope accessScope,
                  AuditService audit, Clock clock) {
        this.attachments = attachments;
        this.files = files;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    /** Stores a PDF (only PDFs, at most the upload limit). */
    BriefingAttachmentResponse upload(MultipartFile file) {
        StoredUpload upload = files.store(file, StoredFiles.Area.BRIEFING_ATTACHMENTS, Set.of(StoredFiles.PDF));
        BriefingAttachment attachment = attachments.save(new BriefingAttachment(upload.fileName(),
                upload.contentType(), upload.sizeBytes(), upload.sha256(), upload.storageKey(),
                accessScope.currentUserId(), clock.instant()));
        audit.record("BRIEFING_ATTACHMENT_UPLOADED", "BRIEFING_ATTACHMENT", attachment.getId(), null,
                Map.of("sizeBytes", upload.sizeBytes()));
        return new BriefingAttachmentResponse(attachment.getId(), attachment.getFileName(), attachment.getSizeBytes());
    }

    boolean exists(UUID attachmentId) {
        return attachments.existsById(attachmentId);
    }

    Optional<BriefingAttachment> find(@Nullable UUID attachmentId) {
        return attachmentId == null ? Optional.empty() : attachments.findById(attachmentId);
    }

    /** The briefing's PDF (NOT_FOUND without one); the download is audited with who opened it ({@code access}). */
    AttachmentFile open(Briefing briefing, String access) {
        BriefingAttachment attachment = find(briefing.getAttachmentId())
                .orElseThrow(() -> ApiException.notFound("The briefing has no attachment."));
        Path file = files.open(attachment.getStorageKey());
        audit.recordAccess("BRIEFING_ATTACHMENT_VIEWED", "BRIEFING", briefing.getId(), null,
                Map.of("attachmentId", attachment.getId(), "access", access));
        return new AttachmentFile(attachment.getFileName(), attachment.getContentType(), attachment.getSizeBytes(),
                file);
    }
}
