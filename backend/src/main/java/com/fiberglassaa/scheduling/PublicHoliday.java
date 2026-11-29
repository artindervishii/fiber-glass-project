package com.fiberglassaa.scheduling;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Table(name = "public_holidays")
public class PublicHoliday {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(nullable = false, length = 10)
    private String region;

    @Column(name = "holiday_date", nullable = false)
    private LocalDate date;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected PublicHoliday() {
    }

    public PublicHoliday(String region, LocalDate date, String name, Instant now) {
        this.region = region;
        this.date = date;
        this.name = name;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(LocalDate date, String name, Instant now) {
        this.date = date;
        this.name = name;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getRegion() {
        return region;
    }

    public LocalDate getDate() {
        return date;
    }

    public String getName() {
        return name;
    }

    public long getVersion() {
        return version;
    }
}
