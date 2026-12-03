package com.fiberglassaa.identity;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Account data for authentication. Logins are normalised: trimmed and lower-case. */
@Service
public class UserAccountService {

    private final UserRepository users;
    private final EmployeeRepository employees;
    private final UserPreferencesRepository preferences;
    private final CompanySettingsService companySettings;
    private final Clock clock;

    public UserAccountService(UserRepository users, EmployeeRepository employees,
                              UserPreferencesRepository preferences, CompanySettingsService companySettings,
                              Clock clock) {
        this.users = users;
        this.employees = employees;
        this.preferences = preferences;
        this.companySettings = companySettings;
        this.clock = clock;
    }

    public static String normaliseLogin(String login) {
        return login.strip().toLowerCase(Locale.ROOT);
    }

    /** Finds the account for an email address or an employee number (already normalised). */
    @Transactional(readOnly = true)
    public Optional<LoginAccount> findByLogin(String normalisedLogin) {
        if (normalisedLogin.contains("@")) {
            return users.findByEmailIgnoreCase(normalisedLogin).map(this::toAccount);
        }
        return employees.findByEmployeeNumberIgnoreCase(normalisedLogin)
                .map(Employee::getUserId)
                .flatMap(users::findWithRolesById)
                .map(this::toAccount);
    }

    @Transactional(readOnly = true)
    public LoginAccount getAccount(UUID userId) {
        return users.findWithRolesById(userId).map(this::toAccount)
                .orElseThrow(() -> ApiException.notFound("User not found."));
    }

    /** Where emails to the user go: the login email, else the employee's contact email. */
    @Transactional(readOnly = true)
    public Optional<String> emailAddress(UUID userId) {
        return users.findById(userId)
                .map(user -> PasswordTokenService.emailOf(user, employees.findByUserId(userId)));
    }

    /** Every normalised login of the user (email and employee number). */
    @Transactional(readOnly = true)
    public List<String> loginKeys(UUID userId) {
        List<String> keys = new ArrayList<>();
        users.findById(userId).map(User::getEmail).ifPresent(email -> keys.add(normaliseLogin(email)));
        employees.findByUserId(userId).ifPresent(e -> keys.add(normaliseLogin(e.getEmployeeNumber())));
        return keys;
    }

    @Transactional
    public void recordSuccessfulLogin(UUID userId) {
        users.findById(userId).ifPresent(user -> user.recordSuccessfulLogin(clock.instant()));
    }

    @Transactional
    public void recordFailedLogin(UUID userId, int failures, @Nullable Instant lockedUntil) {
        users.findById(userId).ifPresent(user -> user.recordFailedLogin(failures, lockedUntil, clock.instant()));
    }

    /** Sets a password chosen by the user; clears the forced change. */
    @Transactional
    /** VALIDATION_FAILED (fieldErrors[field] TOO_SHORT) below the company's minimum password length. */
    public void requireAllowedPassword(String field, String newPassword) {
        if (newPassword.length() < companySettings.securityPolicy().passwordMinLength()) {
            throw ApiException.invalidField(field, FieldErrorCode.TOO_SHORT);
        }
    }

    public void changePassword(UUID userId, String newPasswordHash) {
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        user.changePassword(newPasswordHash, false, clock.instant());
    }

    private LoginAccount toAccount(User user) {
        Optional<Employee> employee = employees.findByUserId(user.getId());
        String language = preferences.findById(user.getId()).map(UserPreferences::getLanguage)
                .orElseGet(() -> companySettings.profile().defaultLanguage());
        String displayName = employee.map(Employee::displayName)
                .orElseGet(() -> user.getEmail() != null ? user.getEmail() : user.getId().toString());
        Set<String> roles = user.getRoles().stream().map(Role::getCode).collect(Collectors.toUnmodifiableSet());
        return new LoginAccount(user.getId(), user.getPasswordHash(), user.getStatus(), user.getLockedUntil(),
                user.isMustChangePassword(), employee.map(Employee::getId).orElse(null),
                employee.map(Employee::isActive).orElse(false), displayName, language, roles);
    }
}
