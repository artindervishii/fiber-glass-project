package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingAudienceType;
import com.fiberglassaa.briefings.api.BriefingStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/**
 * A safety briefing. While it is a DRAFT everything can change; publishing fixes the recipients
 * ({@link BriefingRecipient}) and only the due date can change afterwards. The questions are stored as JSON
 * ({@link BriefingQuestions}).
 */
@Entity
@Table(name = "briefings")
class Briefing {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Version
    private long version;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private BriefingStatus status;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(nullable = false, columnDefinition = "text")
    private String content;

    @Column(name = "content_updated_at", nullable = false)
    private Instant contentUpdatedAt;

    @Column(name = "contact_employee_id")
    private @Nullable UUID contactEmployeeId;

    @Column(name = "contact_name", length = 120)
    private @Nullable String contactName;

    @Column(name = "contact_phone", length = 40)
    private @Nullable String contactPhone;

    @Enumerated(EnumType.STRING)
    @Column(name = "audience_type", nullable = false, length = 10)
    private BriefingAudienceType audienceType;

    @Column(name = "due_on", nullable = false)
    private LocalDate dueOn;

    @Column(name = "repeat_every_months")
    private @Nullable Integer repeatEveryMonths;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String questions;

    @Column(name = "attachment_id")
    private @Nullable UUID attachmentId;

    @Column(name = "previous_briefing_id", updatable = false)
    private @Nullable UUID previousBriefingId;

    @Column(name = "published_at")
    private @Nullable Instant publishedAt;

    @Column(name = "archived_at")
    private @Nullable Instant archivedAt;

    @Column(name = "created_by_user_id", nullable = false, updatable = false)
    private UUID createdByUserId;

    @Column(name = "created_by_employee_id", updatable = false)
    private @Nullable UUID createdByEmployeeId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @ElementCollection
    @CollectionTable(name = "briefing_audience_teams", joinColumns = @JoinColumn(name = "briefing_id"))
    @Column(name = "team_id", nullable = false)
    private Set<UUID> teamIds = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "briefing_audience_employees", joinColumns = @JoinColumn(name = "briefing_id"))
    @Column(name = "employee_id", nullable = false)
    private Set<UUID> employeeIds = new HashSet<>();

    protected Briefing() {
    }

    /** What a manager writes; the same for a new draft, an edit and a copy. */
    record Content(String title, String content, @Nullable UUID contactEmployeeId, @Nullable String contactName,
                   @Nullable String contactPhone, BriefingAudienceType audienceType, Set<UUID> teamIds,
                   Set<UUID> employeeIds, LocalDate dueOn, @Nullable Integer repeatEveryMonths, String questionsJson,
                   @Nullable UUID attachmentId) {
    }

    /** A new draft; {@code previousBriefingId} links an automatic next round to its predecessor. */
    Briefing(Content content, @Nullable UUID previousBriefingId, UUID createdByUserId,
             @Nullable UUID createdByEmployeeId, Instant now) {
        this.status = BriefingStatus.DRAFT;
        this.previousBriefingId = previousBriefingId;
        this.createdByUserId = createdByUserId;
        this.createdByEmployeeId = createdByEmployeeId;
        this.createdAt = now;
        edit(content, now);
    }

    void edit(Content content, Instant now) {
        this.title = content.title();
        this.content = content.content();
        this.contactEmployeeId = content.contactEmployeeId();
        this.contactName = content.contactName();
        this.contactPhone = content.contactPhone();
        this.audienceType = content.audienceType();
        this.teamIds.clear();
        this.teamIds.addAll(content.teamIds());
        this.employeeIds.clear();
        this.employeeIds.addAll(content.employeeIds());
        this.dueOn = content.dueOn();
        this.repeatEveryMonths = content.repeatEveryMonths();
        this.questions = content.questionsJson();
        this.attachmentId = content.attachmentId();
        this.contentUpdatedAt = now;
        this.updatedAt = now;
    }

    /** The briefing as it is, for a copy or the next round. */
    Content content() {
        return new Content(title, content, contactEmployeeId, contactName, contactPhone, audienceType,
                Set.copyOf(teamIds), Set.copyOf(employeeIds), dueOn, repeatEveryMonths, questions, attachmentId);
    }

    void publish(Instant now) {
        this.status = BriefingStatus.PUBLISHED;
        this.publishedAt = now;
        this.updatedAt = now;
    }

    void changeDueDate(LocalDate dueOn, Instant now) {
        this.dueOn = dueOn;
        this.updatedAt = now;
    }

    void archive(Instant now) {
        this.status = BriefingStatus.ARCHIVED;
        this.archivedAt = now;
        this.updatedAt = now;
    }

    UUID getId() {
        return id;
    }

    long getVersion() {
        return version;
    }

    BriefingStatus getStatus() {
        return status;
    }

    String getTitle() {
        return title;
    }

    String getContent() {
        return content;
    }

    Instant getContentUpdatedAt() {
        return contentUpdatedAt;
    }

    @Nullable UUID getContactEmployeeId() {
        return contactEmployeeId;
    }

    @Nullable String getContactName() {
        return contactName;
    }

    @Nullable String getContactPhone() {
        return contactPhone;
    }

    BriefingAudienceType getAudienceType() {
        return audienceType;
    }

    LocalDate getDueOn() {
        return dueOn;
    }

    @Nullable Integer getRepeatEveryMonths() {
        return repeatEveryMonths;
    }

    String getQuestions() {
        return questions;
    }

    @Nullable UUID getAttachmentId() {
        return attachmentId;
    }

    @Nullable UUID getPreviousBriefingId() {
        return previousBriefingId;
    }

    @Nullable Instant getPublishedAt() {
        return publishedAt;
    }

    @Nullable UUID getCreatedByEmployeeId() {
        return createdByEmployeeId;
    }

    UUID getCreatedByUserId() {
        return createdByUserId;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }

    Set<UUID> getTeamIds() {
        return Set.copyOf(teamIds);
    }

    Set<UUID> getEmployeeIds() {
        return Set.copyOf(employeeIds);
    }
}
