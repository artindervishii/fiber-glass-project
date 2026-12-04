package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.AnnouncementStatus;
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
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;
import org.jspecify.annotations.Nullable;

/**
 * A company announcement: to every employee (ALL), team members (TEAMS) or chosen employees (EMPLOYEES). A draft
 * or scheduled one keeps the chosen audience; sending it fixes the recipients and the team names as they are then.
 * The author ({@code publishedBy}) is whoever last saved, scheduled or sent it.
 */
@Entity
@Table(name = "announcements")
public class Announcement {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AnnouncementStatus status;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 2000)
    private String body;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AnnouncementAudience audience;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private AnnouncementPriority priority;

    @Column(name = "scheduled_for")
    private @Nullable Instant scheduledFor;

    @Column(name = "published_at")
    private @Nullable Instant publishedAt;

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

    @Column(name = "last_reminded_at")
    private @Nullable Instant lastRemindedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @ElementCollection
    @CollectionTable(name = "announcement_teams", joinColumns = @JoinColumn(name = "announcement_id"))
    @OrderBy("name")
    private List<AnnouncementTeam> teams = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "announcement_employees", joinColumns = @JoinColumn(name = "announcement_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> employeeIds = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "announcement_recipients", joinColumns = @JoinColumn(name = "announcement_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> recipientIds = new HashSet<>();

    protected Announcement() {
    }

    /** A new draft. */
    Announcement(AnnouncementContent content, UUID authorUserId, @Nullable UUID authorEmployeeId, Instant now) {
        this.status = AnnouncementStatus.DRAFT;
        this.createdAt = now;
        edit(content, authorUserId, authorEmployeeId, now);
    }

    void edit(AnnouncementContent content, UUID authorUserId, @Nullable UUID authorEmployeeId, Instant now) {
        this.title = content.title();
        this.body = content.body();
        this.audience = content.audience();
        this.teams.clear();
        this.teams.addAll(content.teams());
        this.employeeIds.clear();
        this.employeeIds.addAll(content.employeeIds());
        this.priority = content.priority();
        this.confirmationRequested = content.confirmationRequested();
        this.eventStartsAt = content.eventStartsAt();
        this.eventEndsAt = content.eventEndsAt();
        this.locationName = content.locationName();
        this.locationAddress = content.locationAddress();
        this.publishedByUserId = authorUserId;
        this.publishedByEmployeeId = authorEmployeeId;
        this.updatedAt = now;
    }

    void schedule(Instant at, Instant now) {
        this.status = AnnouncementStatus.SCHEDULED;
        this.scheduledFor = at;
        this.updatedAt = now;
    }

    /** Back to a draft (a cancelled schedule). */
    void unschedule(Instant now) {
        this.status = AnnouncementStatus.DRAFT;
        this.scheduledFor = null;
        this.updatedAt = now;
    }

    /** Sends it: the recipients and the team names are fixed as they are now. */
    void send(List<AnnouncementTeam> teamsAsSent, Set<UUID> recipients, Instant now) {
        this.status = AnnouncementStatus.SENT;
        this.publishedAt = now;
        this.teams.clear();
        this.teams.addAll(teamsAsSent);
        this.recipientIds.clear();
        this.recipientIds.addAll(recipients);
        this.recipientCount = recipients.size();
        this.updatedAt = now;
    }

    void reminded(Instant now) {
        this.lastRemindedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public long getVersion() {
        return version;
    }

    public AnnouncementStatus getStatus() {
        return status;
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

    public AnnouncementPriority getPriority() {
        return priority;
    }

    public @Nullable Instant getScheduledFor() {
        return scheduledFor;
    }

    /** When it was sent; absent before. */
    public @Nullable Instant getPublishedAt() {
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

    /** Recipients when it was sent; 0 before. */
    public int getRecipientCount() {
        return recipientCount;
    }

    public List<AnnouncementTeam> getTeams() {
        return List.copyOf(teams);
    }

    /** The chosen employees (audience EMPLOYEES). */
    public Set<UUID> getEmployeeIds() {
        return Set.copyOf(employeeIds);
    }

    /** Recipients are asked to confirm that they have read it. */
    public boolean isConfirmationRequested() {
        return confirmationRequested;
    }

    public @Nullable Instant getLastRemindedAt() {
        return lastRemindedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
