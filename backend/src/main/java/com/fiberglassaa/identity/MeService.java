package com.fiberglassaa.identity;

import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.identity.api.CompanyInfo;
import com.fiberglassaa.identity.api.MeResponse;
import com.fiberglassaa.identity.api.NotificationPreferences;
import com.fiberglassaa.identity.api.PreferencesRequest;
import com.fiberglassaa.identity.api.PreferencesResponse;
import com.fiberglassaa.identity.api.SupervisorRef;
import com.fiberglassaa.organization.CompanyProfile;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.scheduling.WorkScheduleInfo;
import java.time.Clock;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Profile and preferences of the signed-in employee. */
@Service
public class MeService {

    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final EmployeeRepository employees;
    private final UserPreferencesRepository preferences;
    private final EmployeeDirectory directory;
    private final TeamDirectory teams;
    private final WorkCalendarService calendar;
    private final CompanySettingsService companySettings;
    private final Clock clock;

    public MeService(AccessScope accessScope, CurrentUserProvider currentUser, EmployeeRepository employees,
                     UserPreferencesRepository preferences, EmployeeDirectory directory, TeamDirectory teams,
                     WorkCalendarService calendar, CompanySettingsService companySettings, Clock clock) {
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.employees = employees;
        this.preferences = preferences;
        this.directory = directory;
        this.teams = teams;
        this.calendar = calendar;
        this.companySettings = companySettings;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MeResponse getMyProfile() {
        UUID employeeId = accessScope.currentEmployeeId();
        UUID userId = currentUser.current().userId();
        Employee employee = employees.findById(employeeId).orElseThrow();
        IdName team = teams.teamOf(employeeId).orElse(null);
        WorkScheduleInfo schedule = calendar.schedule(employee.getWorkScheduleId());
        CompanyProfile company = companySettings.profile();
        UserPreferences prefs = preferences.findById(userId)
                .orElseGet(() -> new UserPreferences(userId, company.defaultLanguage(), clock.instant()));
        List<String> roles = currentUser.current().roles().stream().sorted().toList();
        return new MeResponse(userId, employeeId, employee.getEmployeeNumber(), employee.getFirstName(),
                employee.getLastName(), employee.displayName(), employee.getEmail(), employee.getPhone(),
                employee.getJobTitle(), team, supervisorOf(employeeId), schedule.weeklyMinutes(), schedule.workDays(),
                new CompanyInfo(company.companyName(), company.companyCity(), company.supportPhone(),
                        company.supportEmail()),
                employee.getTimeZone(), prefs.getLanguage(), IdentityMapper.preferences(prefs), roles);
    }

    @Transactional
    public PreferencesResponse updateMyPreferences(PreferencesRequest request) {
        accessScope.currentEmployeeId();
        UUID userId = currentUser.current().userId();
        UserPreferences prefs = preferences.findById(userId)
                .orElseGet(() -> preferences.save(new UserPreferences(userId, request.language(), clock.instant())));
        NotificationPreferences wanted = request.notificationPreferences();
        prefs.update(request.language(), wanted.leaveUpdates(), wanted.correctionUpdates(),
                wanted.clockOutReminders(), wanted.companyNews(), wanted.syncProblems(),
                wanted.workReminders() != null ? wanted.workReminders() : prefs.isWorkReminders(),
                wanted.quietHours().enabled(), LocalTime.parse(wanted.quietHours().start()),
                LocalTime.parse(wanted.quietHours().end()), clock.instant());
        return new PreferencesResponse(prefs.getLanguage(), IdentityMapper.preferences(prefs));
    }

    /** The first supervisor of the employee's team, by name. */
    private SupervisorRef supervisorOf(UUID employeeId) {
        Map<UUID, EmployeeInfo> supervisors = directory.findAll(teams.supervisorsOf(employeeId));
        return supervisors.values().stream()
                .sorted(Comparator.comparing(EmployeeInfo::lastName).thenComparing(EmployeeInfo::firstName))
                .findFirst()
                .map(info -> new SupervisorRef(info.id(), info.displayName(), info.phone()))
                .orElse(null);
    }
}
