package com.fiberglassaa.organization;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.TimeZones;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.organization.api.AttendancePolicySettings;
import com.fiberglassaa.organization.api.CompanySettingsResponse;
import com.fiberglassaa.organization.api.LeavePolicySettings;
import com.fiberglassaa.organization.api.SecurityPolicySettings;
import com.fiberglassaa.organization.api.UpdateCompanySettingsRequest;
import com.fiberglassaa.organization.api.WorkReminderSettings;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reading and editing company settings (settings.manage). */
@Service
public class CompanySettingsAdminService {

    private final CompanySettingsService settings;
    private final CompanyLogoService logos;
    private final AccessScope accessScope;
    private final AuditService audit;
    private final Clock clock;

    public CompanySettingsAdminService(CompanySettingsService settings, CompanyLogoService logos,
                                       AccessScope accessScope, AuditService audit, Clock clock) {
        this.settings = settings;
        this.logos = logos;
        this.accessScope = accessScope;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CompanySettingsResponse get() {
        accessScope.require(GlobalPermission.SETTINGS_MANAGE);
        return OrganizationMapper.settings(settings.load(), logos.details().orElse(null));
    }

    @Transactional
    public CompanySettingsResponse update(UpdateCompanySettingsRequest request) {
        accessScope.require(GlobalPermission.SETTINGS_MANAGE);
        CompanySettings current = settings.load();
        Versions.require(current.getVersion(), request.version());
        AttendancePolicySettings attendance = request.attendance();
        if (attendance.extendedBreakAfterMinutes() < attendance.breakAfterMinutes()) {
            throw ApiException.invalidField("attendance.extendedBreakAfterMinutes", FieldErrorCode.TOO_SMALL);
        }
        if (attendance.extendedBreakRequiredMinutes() < attendance.breakRequiredMinutes()) {
            throw ApiException.invalidField("attendance.extendedBreakRequiredMinutes", FieldErrorCode.TOO_SMALL);
        }
        if (attendance.nearLimitMinutes() > attendance.dailyLimitMinutes()) {
            throw ApiException.invalidField("attendance.nearLimitMinutes", FieldErrorCode.TOO_LARGE);
        }
        LeavePolicySettings leave = request.leave();
        Instant now = clock.instant();
        current.updateCompany(request.companyName().strip(), request.companyCity(), request.supportPhone(),
                request.supportEmail(), TimeZones.requireValid(request.defaultTimeZone(), "defaultTimeZone"),
                request.defaultHolidayRegion(), request.defaultLanguage(), request.defaultWorkScheduleId(), now);
        CompanyProfile profile = current.profile();
        current.updateRegistration(keep(request.commercialRegister(), profile.commercialRegister()),
                keep(request.addressStreet(), profile.addressStreet()),
                keep(request.addressPostcode(), profile.addressPostcode()),
                keep(request.addressCountry(), profile.addressCountry()), now);
        current.updateAttendancePolicy(new AttendancePolicy(attendance.breakAfterMinutes(),
                attendance.breakRequiredMinutes(), attendance.extendedBreakAfterMinutes(),
                attendance.extendedBreakRequiredMinutes(), attendance.minBreakSeconds(),
                attendance.dailyLimitMinutes(), attendance.nearLimitMinutes(), attendance.overtimeRule(),
                attendance.largeClockSkewMinutes(), attendance.locationRequiredToStart(),
                attendance.autoStopUnconfirmedAtMidnight()), now);
        current.updateLeavePolicy(new LeavePolicy(leave.annualLeaveDays(), leave.carryOverExpiryMonth(),
                leave.carryOverExpiryDay(), leave.halfDaysAllowed(), leave.sickCertificateRequiredFromDay(),
                leave.sickCertificateMaxBytes(), leave.sickCertificateDueWorkingDays()), now);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("attendance", attendance);
        details.put("leave", leave);
        if (request.security() != null) {
            SecurityPolicySettings security = request.security();
            SecurityPolicy before = current.securityPolicy();
            current.updateSecurityPolicy(new SecurityPolicy(security.mfaRequirement(),
                    orElse(security.passwordMinLength(), before.passwordMinLength()),
                    orElse(security.lockoutAttempts(), before.lockoutAttempts()),
                    orElse(security.lockoutMinutes(), before.lockoutMinutes()),
                    orElse(security.webIdleTimeoutMinutes(), before.webIdleTimeoutMinutes()),
                    orElse(security.temporaryPasswordHours(), before.temporaryPasswordHours()),
                    orElse(security.invitationValidityHours(), before.invitationValidityHours())), now);
            details.put("security", request.security());
        }
        if (request.workReminders() != null) {
            WorkReminderSettings reminders = request.workReminders();
            current.updateWorkReminderPolicy(new WorkReminderPolicy(reminders.enabled(),
                    reminders.followUpMinutes()), now);
            details.put("workReminders", reminders);
        }
        audit.record("COMPANY_SETTINGS_UPDATED", "COMPANY_SETTINGS", null, null, details);
        return OrganizationMapper.settings(settings.flush(current), logos.details().orElse(null));
    }

    private static int orElse(@Nullable Integer value, int current) {
        return value == null ? current : value;
    }

    /** Absent keeps the current value; blank clears it. */
    private static @Nullable String keep(@Nullable String sent, @Nullable String current) {
        if (sent == null) {
            return current;
        }
        return sent.isBlank() ? null : sent.strip();
    }
}
