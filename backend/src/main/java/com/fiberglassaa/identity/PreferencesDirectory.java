package com.fiberglassaa.identity;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.ZoneId;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only language and notification preferences for other modules (notification delivery).
 * Employees without stored preferences, or without a login account, get the defaults: every category
 * on, quiet hours off (20:00 to 05:30) and the company's default language.
 */
@Service
@Transactional(readOnly = true)
public class PreferencesDirectory {

    private final EmployeeRepository employees;
    private final UserPreferencesRepository preferences;
    private final CompanySettingsService companySettings;
    private final Clock clock;

    public PreferencesDirectory(EmployeeRepository employees, UserPreferencesRepository preferences,
                                CompanySettingsService companySettings, Clock clock) {
        this.employees = employees;
        this.preferences = preferences;
        this.companySettings = companySettings;
        this.clock = clock;
    }

    /** {@code en}, {@code de} or {@code sq}. NOT_FOUND for an unknown employee. */
    public String language(UUID employeeId) {
        return get(employeeId).language();
    }

    /** NOT_FOUND for an unknown employee. */
    public NotificationSettings notificationPreferences(UUID employeeId) {
        return get(employeeId).notifications();
    }

    /** NOT_FOUND for an unknown employee. */
    public EmployeePreferences get(UUID employeeId) {
        EmployeePreferences result = forEmployees(List.of(employeeId)).get(employeeId);
        if (result == null) {
            throw ApiException.notFound("Employee not found.");
        }
        return result;
    }

    /** Preferences of many employees in two queries; unknown IDs are left out. */
    public Map<UUID, EmployeePreferences> forEmployees(Collection<UUID> employeeIds) {
        Map<UUID, EmployeePreferences> result = new HashMap<>();
        if (employeeIds.isEmpty()) {
            return result;
        }
        List<Employee> found = employees.findAllByIdIn(Set.copyOf(employeeIds));
        Set<UUID> userIds = found.stream().map(Employee::getUserId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<UUID, UserPreferences> stored = preferences.findAllById(userIds).stream()
                .collect(Collectors.toMap(UserPreferences::getUserId, prefs -> prefs));
        String defaultLanguage = companySettings.profile().defaultLanguage();
        for (Employee employee : found) {
            UserPreferences prefs = employee.getUserId() == null ? null : stored.get(employee.getUserId());
            if (prefs == null) {
                // Not saved: the entity's own defaults, never persisted here.
                prefs = new UserPreferences(employee.getId(), defaultLanguage, clock.instant());
            }
            result.put(employee.getId(), new EmployeePreferences(employee.getId(), prefs.getLanguage(),
                    ZoneId.of(employee.getTimeZone()), NotificationSettings.of(prefs)));
        }
        return result;
    }
}
