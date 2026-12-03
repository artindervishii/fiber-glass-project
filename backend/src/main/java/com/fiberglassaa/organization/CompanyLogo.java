package com.fiberglassaa.organization;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** The company logo: one row at most (id 1), kept in the database and served only through the API. */
@Entity
@Table(name = "company_logo")
class CompanyLogo {

    static final short ID = 1;

    @Id
    private short id = ID;

    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false)
    private byte[] content;

    @Column(name = "content_type", nullable = false, length = 20)
    private String contentType;

    @Column(nullable = false)
    private int width;

    @Column(nullable = false)
    private int height;

    @Column(name = "size_bytes", nullable = false)
    private int sizeBytes;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by", nullable = false)
    private UUID updatedBy;

    protected CompanyLogo() {
    }

    CompanyLogo(LogoImages.Checked image, UUID updatedBy, Instant now) {
        replace(image, updatedBy, now);
    }

    void replace(LogoImages.Checked image, UUID updatedBy, Instant now) {
        this.content = image.content();
        this.contentType = image.contentType();
        this.width = image.width();
        this.height = image.height();
        this.sizeBytes = image.content().length;
        this.updatedBy = updatedBy;
        this.updatedAt = now;
    }

    byte[] getContent() {
        return content;
    }

    String getContentType() {
        return contentType;
    }

    int getWidth() {
        return width;
    }

    int getHeight() {
        return height;
    }

    int getSizeBytes() {
        return sizeBytes;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }
}
