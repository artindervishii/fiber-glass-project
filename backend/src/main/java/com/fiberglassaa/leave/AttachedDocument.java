package com.fiberglassaa.leave;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.time.Instant;
import java.util.UUID;

/** A document (owned by the documents module) attached to a leave request. */
@Embeddable
public class AttachedDocument {

    @Column(name = "document_id", nullable = false)
    private UUID documentId;

    @Column(name = "attached_at", nullable = false)
    private Instant attachedAt;

    protected AttachedDocument() {
    }

    AttachedDocument(UUID documentId, Instant attachedAt) {
        this.documentId = documentId;
        this.attachedAt = attachedAt;
    }

    public UUID getDocumentId() {
        return documentId;
    }

    public Instant getAttachedAt() {
        return attachedAt;
    }
}
