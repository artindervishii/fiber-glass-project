package com.fiberglassaa.qualifications;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A kind of qualification or certificate, with the reminder lead time before its records expire. */
@Entity
@Table(name = "qualification_types")
class QualificationType {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 500)
    private @Nullable String description;

    @Column(name = "default_validity_months")
    private @Nullable Integer defaultValidityMonths;

    @Column(name = "reminder_days", nullable = false)
    private int reminderDays;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected QualificationType() {
    }

    QualificationType(String name, @Nullable String description, @Nullable Integer defaultValidityMonths,
                      int reminderDays, boolean active, Instant now) {
        this.createdAt = now;
        update(name, description, defaultValidityMonths, reminderDays, active, now);
    }

    void update(String name, @Nullable String description, @Nullable Integer defaultValidityMonths, int reminderDays,
                boolean active, Instant now) {
        this.name = name;
        this.description = description;
        this.defaultValidityMonths = defaultValidityMonths;
        this.reminderDays = reminderDays;
        this.active = active;
        this.updatedAt = now;
    }

    UUID getId() {
        return id;
    }

    long getVersion() {
        return version;
    }

    String getName() {
        return name;
    }

    @Nullable String getDescription() {
        return description;
    }

    @Nullable Integer getDefaultValidityMonths() {
        return defaultValidityMonths;
    }

    int getReminderDays() {
        return reminderDays;
    }

    boolean isActive() {
        return active;
    }
}
