package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.organization.api.CompanyLogoResponse;
import com.fiberglassaa.organization.api.AssignedJobSiteResponse;
import com.fiberglassaa.organization.api.AssignmentResponse;
import com.fiberglassaa.organization.api.AttendancePolicySettings;
import com.fiberglassaa.organization.api.WorkReminderSettings;
import com.fiberglassaa.organization.api.CompanySettingsResponse;
import com.fiberglassaa.organization.api.SecurityPolicySettings;
import com.fiberglassaa.organization.api.JobSiteResponse;
import com.fiberglassaa.organization.api.LeavePolicySettings;
import com.fiberglassaa.organization.api.ProjectResponse;
import com.fiberglassaa.organization.api.TeamResponse;
import com.fiberglassaa.organization.api.TeamSummaryResponse;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Entity → DTO mapping for the organization module. */
final class OrganizationMapper {

    private OrganizationMapper() {
    }

    static List<EmployeeRef> refs(Collection<UUID> ids, Map<UUID, EmployeeRef> known) {
        return ids.stream().map(known::get).filter(Objects::nonNull)
                .sorted(Comparator.comparing(EmployeeRef::displayName)).toList();
    }

    static TeamSummaryResponse teamSummary(Team team, int memberCount, List<EmployeeRef> supervisors) {
        return new TeamSummaryResponse(team.getId(), team.getName(), team.getDescription(), team.isActive(),
                memberCount, supervisors);
    }

    static TeamResponse team(Team team, Map<UUID, EmployeeRef> refs) {
        return new TeamResponse(team.getId(), team.getName(), team.getDescription(), team.isActive(),
                refs(team.getMemberIds(), refs), refs(team.getSupervisorIds(), refs), team.getCreatedAt(),
                team.getUpdatedAt(), team.getVersion());
    }

    static ProjectResponse project(Project project, int jobSiteCount) {
        return new ProjectResponse(project.getId(), project.getCode(), project.getName(), project.getDescription(),
                project.getClientName(), project.getStatus(), project.getStartsOn(), project.getEndsOn(),
                jobSiteCount, project.getCreatedAt(), project.getUpdatedAt(), project.getVersion());
    }

    static JobSiteResponse jobSite(JobSite site, IdName project) {
        return new JobSiteResponse(site.getId(), project, site.getName(), site.getDescription(), site.getAddressLine(),
                site.getPostalCode(), site.getCity(), site.getCountryCode(), site.getLatitude(), site.getLongitude(),
                site.isActive(), site.getCreatedAt(), site.getUpdatedAt(), site.getVersion());
    }

    static AssignedJobSiteResponse assigned(AssignedJobSite site) {
        return new AssignedJobSiteResponse(site.id(), site.name(), site.description(), site.addressLine(),
                site.postalCode(), site.city(), site.latitude(), site.longitude(),
                new IdName(site.projectId(), site.projectName()), site.assignedToday());
    }

    static AssignmentResponse assignment(EmployeeAssignment assignment, EmployeeRef employee, IdName project,
                                         @Nullable IdName jobSite) {
        return new AssignmentResponse(assignment.getId(), employee, project, jobSite, assignment.getValidFrom(),
                assignment.getValidTo(), assignment.getCreatedAt(), assignment.getVersion());
    }

    static SecurityPolicySettings security(SecurityPolicy policy) {
        return new SecurityPolicySettings(policy.mfaRequirement(), policy.passwordMinLength(),
                policy.lockoutAttempts(), policy.lockoutMinutes(), policy.webIdleTimeoutMinutes(),
                policy.temporaryPasswordHours(), policy.invitationValidityHours());
    }

    static WorkReminderSettings workReminders(WorkReminderPolicy policy) {
        return new WorkReminderSettings(policy.enabled(), policy.followUpMinutes());
    }

    static CompanySettingsResponse settings(CompanySettings settings, @Nullable CompanyLogoResponse logo) {
        CompanyProfile profile = settings.profile();
        AttendancePolicy attendance = settings.attendancePolicy();
        LeavePolicy leave = settings.leavePolicy();
        return new CompanySettingsResponse(profile.companyName(), profile.companyCity(), profile.supportPhone(),
                profile.supportEmail(), profile.commercialRegister(), profile.addressStreet(),
                profile.addressPostcode(), profile.addressCountry(), profile.defaultTimeZone(), profile.defaultHolidayRegion(),
                profile.defaultLanguage(), profile.defaultWorkScheduleId(),
                new AttendancePolicySettings(attendance.breakAfterMinutes(), attendance.breakRequiredMinutes(),
                        attendance.extendedBreakAfterMinutes(), attendance.extendedBreakRequiredMinutes(),
                        attendance.minBreakSeconds(), attendance.dailyLimitMinutes(), attendance.nearLimitMinutes(),
                        attendance.overtimeRule(), attendance.largeClockSkewMinutes(),
                        attendance.locationRequiredToStart(), attendance.autoStopUnconfirmedAtMidnight()),
                new LeavePolicySettings(leave.annualLeaveDays(), leave.carryOverExpiryMonth(),
                        leave.carryOverExpiryDay(), leave.halfDaysAllowed(), leave.sickCertificateRequiredFromDay(),
                        leave.sickCertificateMaxBytes(), leave.sickCertificateDueWorkingDays()),
                security(settings.securityPolicy()), workReminders(settings.workReminderPolicy()), logo,
                settings.getUpdatedAt(), settings.getVersion());
    }
}
