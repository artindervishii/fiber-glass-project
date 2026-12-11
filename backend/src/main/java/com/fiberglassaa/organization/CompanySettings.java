package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.MfaRequirement;
import com.fiberglassaa.organization.api.OvertimeRule;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.jspecify.annotations.Nullable;

/** The single company settings row (id 1): company info, defaults and every business policy. */
@Entity
@Table(name = "company_settings")
public class CompanySettings {

    static final int SINGLETON_ID = 1;

    @Id
    private Integer id;

    @Column(name = "company_name", nullable = false, length = 200)
    private String companyName;

    @Column(name = "company_city", length = 100)
    private @Nullable String companyCity;

    @Column(name = "support_phone", length = 50)
    private @Nullable String supportPhone;

    @Column(name = "support_email", length = 254)
    private @Nullable String supportEmail;

    @Column(name = "commercial_register", length = 100)
    private @Nullable String commercialRegister;

    @Column(name = "address_street", length = 200)
    private @Nullable String addressStreet;

    @Column(name = "address_postcode", length = 20)
    private @Nullable String addressPostcode;

    /** ISO 3166-1 alpha-2, stored as char(2). */
    @Column(name = "address_country", length = 2)
    @JdbcTypeCode(SqlTypes.CHAR)
    private @Nullable String addressCountry;

    @Column(name = "default_time_zone", nullable = false, length = 64)
    private String defaultTimeZone;

    @Column(name = "default_holiday_region", nullable = false, length = 10)
    private String defaultHolidayRegion;

    @Column(name = "default_language", nullable = false, length = 5)
    private String defaultLanguage;

    @Column(name = "default_work_schedule_id")
    private @Nullable UUID defaultWorkScheduleId;

    @Column(name = "break_after_minutes", nullable = false)
    private int breakAfterMinutes;

    @Column(name = "break_required_minutes", nullable = false)
    private int breakRequiredMinutes;

    @Column(name = "extended_break_after_minutes", nullable = false)
    private int extendedBreakAfterMinutes;

    @Column(name = "extended_break_required_minutes", nullable = false)
    private int extendedBreakRequiredMinutes;

    @Column(name = "min_break_seconds", nullable = false)
    private int minBreakSeconds;

    @Column(name = "daily_limit_minutes", nullable = false)
    private int dailyLimitMinutes;

    @Column(name = "near_limit_minutes", nullable = false)
    private int nearLimitMinutes;

    @Enumerated(EnumType.STRING)
    @Column(name = "overtime_rule", nullable = false, length = 30)
    private OvertimeRule overtimeRule;

    @Column(name = "large_clock_skew_minutes", nullable = false)
    private int largeClockSkewMinutes;

    @Column(name = "location_required_to_start", nullable = false)
    private boolean locationRequiredToStart;

    @Column(name = "auto_stop_unconfirmed_at_midnight", nullable = false)
    private boolean autoStopUnconfirmedAtMidnight;

    @Column(name = "annual_leave_days", nullable = false)
    private int annualLeaveDays;

    @Column(name = "leave_carry_over_expiry_month", nullable = false)
    private int leaveCarryOverExpiryMonth;

    @Column(name = "leave_carry_over_expiry_day", nullable = false)
    private int leaveCarryOverExpiryDay;

    @Column(name = "leave_half_days_allowed", nullable = false)
    private boolean leaveHalfDaysAllowed;

    @Column(name = "sick_certificate_required_from_day", nullable = false)
    private int sickCertificateRequiredFromDay;

    @Column(name = "sick_certificate_max_bytes", nullable = false)
    private int sickCertificateMaxBytes;

    @Column(name = "sick_certificate_due_working_days", nullable = false)
    private int sickCertificateDueWorkingDays;

    @Enumerated(EnumType.STRING)
    @Column(name = "mfa_requirement", nullable = false, length = 30)
    private MfaRequirement mfaRequirement;

    @Column(name = "password_min_length", nullable = false)
    private int passwordMinLength;

    @Column(name = "lockout_attempts", nullable = false)
    private int lockoutAttempts;

    @Column(name = "lockout_minutes", nullable = false)
    private int lockoutMinutes;

    @Column(name = "web_idle_timeout_minutes", nullable = false)
    private int webIdleTimeoutMinutes;

    @Column(name = "temporary_password_hours", nullable = false)
    private int temporaryPasswordHours;

    @Column(name = "invitation_validity_hours", nullable = false)
    private int invitationValidityHours;

    @Column(name = "work_reminders_enabled", nullable = false)
    private boolean workRemindersEnabled;

    @Column(name = "work_reminder_follow_up_minutes", nullable = false)
    private int workReminderFollowUpMinutes;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected CompanySettings() {
    }

    public void updateCompany(String companyName, @Nullable String companyCity, @Nullable String supportPhone,
                              @Nullable String supportEmail, String defaultTimeZone, String defaultHolidayRegion,
                              String defaultLanguage, @Nullable UUID defaultWorkScheduleId, Instant now) {
        this.companyName = companyName;
        this.companyCity = companyCity;
        this.supportPhone = supportPhone;
        this.supportEmail = supportEmail;
        this.defaultTimeZone = defaultTimeZone;
        this.defaultHolidayRegion = defaultHolidayRegion;
        this.defaultLanguage = defaultLanguage;
        this.defaultWorkScheduleId = defaultWorkScheduleId;
        this.updatedAt = now;
    }

    public void updateAttendancePolicy(AttendancePolicy policy, Instant now) {
        this.breakAfterMinutes = policy.breakAfterMinutes();
        this.breakRequiredMinutes = policy.breakRequiredMinutes();
        this.extendedBreakAfterMinutes = policy.extendedBreakAfterMinutes();
        this.extendedBreakRequiredMinutes = policy.extendedBreakRequiredMinutes();
        this.minBreakSeconds = policy.minBreakSeconds();
        this.dailyLimitMinutes = policy.dailyLimitMinutes();
        this.nearLimitMinutes = policy.nearLimitMinutes();
        this.overtimeRule = policy.overtimeRule();
        this.largeClockSkewMinutes = policy.largeClockSkewMinutes();
        this.locationRequiredToStart = policy.locationRequiredToStart();
        this.autoStopUnconfirmedAtMidnight = policy.autoStopUnconfirmedAtMidnight();
        this.updatedAt = now;
    }

    public void updateLeavePolicy(LeavePolicy policy, Instant now) {
        this.annualLeaveDays = policy.annualLeaveDays();
        this.leaveCarryOverExpiryMonth = policy.carryOverExpiryMonth();
        this.leaveCarryOverExpiryDay = policy.carryOverExpiryDay();
        this.leaveHalfDaysAllowed = policy.halfDaysAllowed();
        this.sickCertificateRequiredFromDay = policy.sickCertificateRequiredFromDay();
        this.sickCertificateMaxBytes = policy.sickCertificateMaxBytes();
        this.sickCertificateDueWorkingDays = policy.sickCertificateDueWorkingDays();
        this.updatedAt = now;
    }

    public void updateSecurityPolicy(SecurityPolicy policy, Instant now) {
        this.mfaRequirement = policy.mfaRequirement();
        this.passwordMinLength = policy.passwordMinLength();
        this.lockoutAttempts = policy.lockoutAttempts();
        this.lockoutMinutes = policy.lockoutMinutes();
        this.webIdleTimeoutMinutes = policy.webIdleTimeoutMinutes();
        this.temporaryPasswordHours = policy.temporaryPasswordHours();
        this.invitationValidityHours = policy.invitationValidityHours();
        this.updatedAt = now;
    }

    public void updateWorkReminderPolicy(WorkReminderPolicy policy, Instant now) {
        this.workRemindersEnabled = policy.enabled();
        this.workReminderFollowUpMinutes = policy.followUpMinutes();
        this.updatedAt = now;
    }

    public WorkReminderPolicy workReminderPolicy() {
        return new WorkReminderPolicy(workRemindersEnabled, workReminderFollowUpMinutes);
    }

    public SecurityPolicy securityPolicy() {
        return new SecurityPolicy(mfaRequirement, passwordMinLength, lockoutAttempts, lockoutMinutes,
                webIdleTimeoutMinutes, temporaryPasswordHours, invitationValidityHours);
    }

    public AttendancePolicy attendancePolicy() {
        return new AttendancePolicy(breakAfterMinutes, breakRequiredMinutes, extendedBreakAfterMinutes,
                extendedBreakRequiredMinutes, minBreakSeconds, dailyLimitMinutes, nearLimitMinutes, overtimeRule,
                largeClockSkewMinutes, locationRequiredToStart, autoStopUnconfirmedAtMidnight);
    }

    public LeavePolicy leavePolicy() {
        return new LeavePolicy(annualLeaveDays, leaveCarryOverExpiryMonth, leaveCarryOverExpiryDay,
                leaveHalfDaysAllowed, sickCertificateRequiredFromDay, sickCertificateMaxBytes,
                sickCertificateDueWorkingDays);
    }

    public CompanyProfile profile() {
        return new CompanyProfile(companyName, companyCity, supportPhone, supportEmail, defaultTimeZone,
                defaultHolidayRegion, defaultLanguage, defaultWorkScheduleId, commercialRegister, addressStreet,
                addressPostcode, addressCountry);
    }

    /** Commercial register and postal address; the city is {@code companyCity}. */
    public void updateRegistration(@Nullable String commercialRegister, @Nullable String addressStreet,
                                   @Nullable String addressPostcode, @Nullable String addressCountry, Instant now) {
        this.commercialRegister = commercialRegister;
        this.addressStreet = addressStreet;
        this.addressPostcode = addressPostcode;
        this.addressCountry = addressCountry;
        this.updatedAt = now;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public long getVersion() {
        return version;
    }
}
