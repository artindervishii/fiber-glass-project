package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/** A company announcement (audience ALL) or team update (TEAMS) with its audience as published. */
@Entity
@Table(name = "announcements")
public class Announcement {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 2000)
    private String body;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AnnouncementAudience audience;

    @Column(name = "published_at", nullable = false)
    private Instant publishedAt;

    @Column(name = "published_by_user_id", nullable = false)
    private UUID publishedByUserId;

    @Column(name = "published_by_employee_id")
    private @Nullable UUID publishedByEmployeeId;

    @Column(name = "event_starts_at")
    private @Nullable Instant eventStartsAt;

    @Column(name = "event_ends_at")
    private @Nullable Instant eventEndsAt;

    @Column(name = "location_name", length = 150)
    private @Nullable String locationName;

    @Column(name = "location_address")
    private @Nullable String locationAddress;

    @Column(name = "recipient_count", nullable = false)
    private int recipientCount;

    @Column(name = "confirmation_requested", nullable = false)
    private boolean confirmationRequested;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AnnouncementPriority priority;

    @Column(name = "last_reminded_at")
    private @Nullable Instant lastRemindedAt;

    @ElementCollection
    @CollectionTable(name = "announcement_teams", joinColumns = @JoinColumn(name = "announcement_id"))
    @OrderBy("name")
    private List<AnnouncementTeam> teams = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "announcement_recipients", joinColumns = @JoinColumn(name = "announcement_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> recipientIds = new HashSet<>();

    protected Announcement() {
    }

    Announcement(String title, String body, AnnouncementAudience audience, List<AnnouncementTeam> teams,
                 Set<UUID> recipientIds,
                 UUID publishedByUserId, @Nullable UUID publishedByEmployeeId, @Nullable Instant eventStartsAt,
                 @Nullable Instant eventEndsAt, @Nullable String locationName, @Nullable String locationAddress,
                 boolean confirmationRequested, AnnouncementPriority priority, Instant publishedAt) {
        this.priority = priority;
        this.title = title;
        this.body = body;
        this.audience = audience;
        this.teams = new ArrayList<>(teams);
        this.recipientIds = new HashSet<>(recipientIds);
        this.recipientCount = recipientIds.size();
        this.publishedByUserId = publishedByUserId;
        this.publishedByEmployeeId = publishedByEmployeeId;
        this.eventStartsAt = eventStartsAt;
        this.eventEndsAt = eventEndsAt;
        this.locationName = locationName;
        this.locationAddress = locationAddress;
        this.confirmationRequested = confirmationRequested;
        this.publishedAt = publishedAt;
    }

    void reminded(Instant now) {
        this.lastRemindedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public AnnouncementAudience getAudience() {
        return audience;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public UUID getPublishedByUserId() {
        return publishedByUserId;
    }

    public @Nullable UUID getPublishedByEmployeeId() {
        return publishedByEmployeeId;
    }

    public @Nullable Instant getEventStartsAt() {
        return eventStartsAt;
    }

    public @Nullable Instant getEventEndsAt() {
        return eventEndsAt;
    }

    public @Nullable String getLocationName() {
        return locationName;
    }

    public @Nullable String getLocationAddress() {
        return locationAddress;
    }

    public int getRecipientCount() {
        return recipientCount;
    }

    public List<AnnouncementTeam> getTeams() {
        return List.copyOf(teams);
    }

    /** Recipients are asked to confirm that they have read it. */
    public boolean isConfirmationRequested() {
        return confirmationRequested;
    }

    public AnnouncementPriority getPriority() {
        return priority;
    }

    public @Nullable Instant getLastRemindedAt() {
        return lastRemindedAt;
    }
}
