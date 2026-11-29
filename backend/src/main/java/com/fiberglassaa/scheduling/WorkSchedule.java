package com.fiberglassaa.scheduling;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.DayOfWeek;
import java.time.Instant;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** Contracted minutes per ISO weekday (1 = Monday). Days without a row have no target. */
@Entity
@Table(name = "work_schedules")
public class WorkSchedule {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(nullable = false, unique = true, length = 100)
    private String name;

    @Column(length = 500)
    private @Nullable String description;

    @Column(nullable = false)
    private boolean active = true;

    @ElementCollection
    @CollectionTable(name = "work_schedule_days", joinColumns = @JoinColumn(name = "work_schedule_id"))
    @MapKeyColumn(name = "day_of_week")
    @Column(name = "target_minutes", nullable = false)
    private Map<Integer, Integer> minutesByIsoDay = new HashMap<>();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected WorkSchedule() {
    }

    public WorkSchedule(String name, @Nullable String description, Map<DayOfWeek, Integer> minutes, Instant now) {
        this.name = name;
        this.description = description;
        replaceDays(minutes);
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void update(String name, @Nullable String description, boolean active, Map<DayOfWeek, Integer> minutes,
                       Instant now) {
        this.name = name;
        this.description = description;
        this.active = active;
        replaceDays(minutes);
        this.updatedAt = now;
    }

    private void replaceDays(Map<DayOfWeek, Integer> minutes) {
        minutesByIsoDay.clear();
        minutes.forEach((day, value) -> {
            if (value > 0) {
                minutesByIsoDay.put(day.getValue(), value);
            }
        });
    }

    /** All seven days, 0 where the schedule has no target. */
    public Map<DayOfWeek, Integer> minutesByDay() {
        Map<DayOfWeek, Integer> result = new EnumMap<>(DayOfWeek.class);
        for (DayOfWeek day : DayOfWeek.values()) {
            result.put(day, minutesByIsoDay.getOrDefault(day.getValue(), 0));
        }
        return result;
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public @Nullable String getDescription() {
        return description;
    }

    public boolean isActive() {
        return active;
    }

    public long getVersion() {
        return version;
    }
}
