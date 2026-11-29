package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.JobSiteRef;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

@Entity
@Table(name = "job_sites")
public class JobSite {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "project_id", nullable = false)
    private UUID projectId;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 255)
    private @Nullable String description;

    @Column(name = "address_line", length = 255)
    private @Nullable String addressLine;

    @Column(name = "postal_code", length = 20)
    private @Nullable String postalCode;

    @Column(length = 100)
    private @Nullable String city;

    @Column(name = "country_code", length = 2)
    private @Nullable String countryCode;

    private @Nullable Double latitude;

    private @Nullable Double longitude;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected JobSite() {
    }

    public JobSite(UUID projectId, String name, Instant now) {
        this.projectId = projectId;
        this.name = name;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(String name, @Nullable String description, @Nullable String addressLine,
                       @Nullable String postalCode, @Nullable String city, @Nullable String countryCode,
                       @Nullable Double latitude, @Nullable Double longitude, boolean active, Instant now) {
        this.name = name;
        this.description = description;
        this.addressLine = addressLine;
        this.postalCode = postalCode;
        this.city = city;
        this.countryCode = countryCode;
        this.latitude = latitude;
        this.longitude = longitude;
        this.active = active;
        this.updatedAt = now;
    }

    public JobSiteRef toRef() {
        return new JobSiteRef(id, name, addressLine);
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public String getName() {
        return name;
    }

    public @Nullable String getDescription() {
        return description;
    }

    public @Nullable String getAddressLine() {
        return addressLine;
    }

    public @Nullable String getPostalCode() {
        return postalCode;
    }

    public @Nullable String getCity() {
        return city;
    }

    public @Nullable String getCountryCode() {
        return countryCode;
    }

    public @Nullable Double getLatitude() {
        return latitude;
    }

    public @Nullable Double getLongitude() {
        return longitude;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getVersion() {
        return version;
    }
}
