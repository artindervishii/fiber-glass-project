package com.fiberglassaa.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "user_preferences")
public class UserPreferences {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(nullable = false, length = 5)
    private String language;

    @Column(name = "notify_leave_updates", nullable = false)
    private boolean leaveUpdates = true;

    @Column(name = "notify_correction_updates", nullable = false)
    private boolean correctionUpdates = true;

    @Column(name = "notify_clock_out_reminders", nullable = false)
    private boolean clockOutReminders = true;

    @Column(name = "notify_company_news", nullable = false)
    private boolean companyNews = true;

    @Column(name = "notify_sync_problems", nullable = false)
    private boolean syncProblems = true;

    @Column(name = "notify_work_reminders", nullable = false)
    private boolean workReminders = true;

    @Column(name = "quiet_hours_enabled", nullable = false)
    private boolean quietHoursEnabled;

    @Column(name = "quiet_hours_start", nullable = false)
    private LocalTime quietHoursStart = LocalTime.of(20, 0);

    @Column(name = "quiet_hours_end", nullable = false)
    private LocalTime quietHoursEnd = LocalTime.of(5, 30);

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private Long version;

    protected UserPreferences() {
    }

    public UserPreferences(UUID userId, String language, Instant now) {
        this.userId = userId;
        this.language = language;
        this.updatedAt = now;
    }

    public void update(String language, boolean leaveUpdates, boolean correctionUpdates, boolean clockOutReminders,
                       boolean companyNews, boolean syncProblems, boolean workReminders, boolean quietHoursEnabled,
                       LocalTime quietHoursStart, LocalTime quietHoursEnd, Instant now) {
        this.language = language;
        this.leaveUpdates = leaveUpdates;
        this.correctionUpdates = correctionUpdates;
        this.clockOutReminders = clockOutReminders;
        this.companyNews = companyNews;
        this.syncProblems = syncProblems;
        this.workReminders = workReminders;
        this.quietHoursEnabled = quietHoursEnabled;
        this.quietHoursStart = quietHoursStart;
        this.quietHoursEnd = quietHoursEnd;
        this.updatedAt = now;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getLanguage() {
        return language;
    }

    public boolean isLeaveUpdates() {
        return leaveUpdates;
    }

    public boolean isCorrectionUpdates() {
        return correctionUpdates;
    }

    public boolean isClockOutReminders() {
        return clockOutReminders;
    }

    public boolean isCompanyNews() {
        return companyNews;
    }

    public boolean isSyncProblems() {
        return syncProblems;
    }

    public boolean isWorkReminders() {
        return workReminders;
    }

    public boolean isQuietHoursEnabled() {
        return quietHoursEnabled;
    }

    public LocalTime getQuietHoursStart() {
        return quietHoursStart;
    }

    public LocalTime getQuietHoursEnd() {
        return quietHoursEnd;
    }
}
