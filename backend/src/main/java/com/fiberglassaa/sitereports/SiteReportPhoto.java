package com.fiberglassaa.sitereports;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A photo of a site report; the file is in the document storage under {@code site-photos/}. */
@Entity
@Table(name = "site_report_photos")
class SiteReportPhoto {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "report_id", nullable = false, updatable = false)
    private UUID reportId;

    @Column(length = 200)
    private @Nullable String caption;

    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(nullable = false, length = 64)
    private String sha256;

    @Column(name = "storage_key", nullable = false, unique = true, length = 150)
    private String storageKey;

    @Column(name = "uploaded_by_employee_id", nullable = false)
    private UUID uploadedByEmployeeId;

    @Column(name = "uploaded_at", nullable = false)
    private Instant uploadedAt;

    protected SiteReportPhoto() {
    }

    SiteReportPhoto(UUID reportId, @Nullable String caption, String contentType, long sizeBytes, String sha256,
                    String storageKey, UUID uploadedByEmployeeId, Instant uploadedAt) {
        this.reportId = reportId;
        this.caption = caption;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
        this.sha256 = sha256;
        this.storageKey = storageKey;
        this.uploadedByEmployeeId = uploadedByEmployeeId;
        this.uploadedAt = uploadedAt;
    }

    UUID getId() {
        return id;
    }

    UUID getReportId() {
        return reportId;
    }

    @Nullable String getCaption() {
        return caption;
    }

    String getContentType() {
        return contentType;
    }

    long getSizeBytes() {
        return sizeBytes;
    }

    String getStorageKey() {
        return storageKey;
    }

    UUID getUploadedByEmployeeId() {
        return uploadedByEmployeeId;
    }

    Instant getUploadedAt() {
        return uploadedAt;
    }
}
