package com.fiberglassaa.identity;

import com.fiberglassaa.mail.MailBranding;
import com.fiberglassaa.mail.MailContent;
import com.fiberglassaa.mail.MailService;
import com.fiberglassaa.mail.MailTemplates;
import com.fiberglassaa.mail.MailTemplates.PasswordChange;
import com.fiberglassaa.mail.OutgoingMail;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The account emails: the welcome email with its activation link, the reset link, and the confirmation after a
 * password change. Each is rendered in the person's language and time zone and leaves after the caller's
 * transaction commits. None carries a password.
 */
@Component
class AccountMails {

    private static final Logger log = LoggerFactory.getLogger(AccountMails.class);
    /** The dashboard's sign-in page, linked from the welcome email of accounts that may use the dashboard. */
    private static final String SIGN_IN_PATH = "/sign-in";

    private final MailService mail;
    private final MailTemplates templates;
    private final MailBranding branding;
    private final CompanySettingsService companySettings;
    private final AccessService access;
    private final UserPreferencesRepository preferences;
    private final EmployeeRepository employees;
    private final PasswordTokenProperties properties;
    private final Clock clock;

    AccountMails(MailService mail, MailTemplates templates, MailBranding branding,
                 CompanySettingsService companySettings, AccessService access, UserPreferencesRepository preferences,
                 EmployeeRepository employees, PasswordTokenProperties properties, Clock clock) {
        this.mail = mail;
        this.templates = templates;
        this.branding = branding;
        this.companySettings = companySettings;
        this.access = access;
        this.preferences = preferences;
        this.employees = employees;
        this.properties = properties;
        this.clock = clock;
    }

    boolean configured() {
        return mail.configured();
    }

    /** How long a link email may stay unsent before it counts as failed. */
    Duration pendingTimeout() {
        return mail.pendingTimeout();
    }

    /** The activation link's address in the dashboard (token in the fragment). */
    String invitationLink(String token) {
        return mail.webAdminLink(properties.invitationPath(), token);
    }

    /** Queues the welcome email with the activation link; {@code reference} is the link's ID. */
    void sendInvitation(User user, Employee employee, String email, String language, String token,
                        Instant expiresAt, UUID reference) {
        boolean dashboard = access.opensDashboard(roleCodes(user));
        MailContent content = templates.invitation(branding.current(), language, new MailTemplates.Invitation(
                employee.getFirstName(), email, employee.getEmployeeNumber(), invitationLink(token), expiresAt,
                zoneOf(Optional.of(employee)), dashboard ? mail.webAdminLink(SIGN_IN_PATH) : null,
                mail.mobileAppLink()));
        mail.sendAfterCommit(new OutgoingMail(email, content, "INVITATION", reference));
    }

    /** Queues a password-reset email; {@code reference} is the link's ID. */
    void sendReset(User user, Optional<Employee> employee, String email, String language, String token,
                   Instant expiresAt, Duration validity, UUID reference) {
        MailContent content = templates.passwordReset(branding.current(), language, firstName(user, employee),
                mail.webAdminLink(properties.resetPath(), token), expiresAt, validity, zoneOf(employee));
        mail.sendAfterCommit(new OutgoingMail(email, content, "PASSWORD_RESET", reference));
    }

    /**
     * Confirms a password change to the account's email address, when it has one. Sent after the commit; the
     * result is only logged (there is no link whose status could show it).
     */
    void sendPasswordChanged(User user, PasswordChange how) {
        Optional<Employee> employee = employees.findByUserId(user.getId());
        String email = PasswordTokenService.emailOf(user, employee);
        if (email == null || !mail.configured()) {
            log.info("No password-change confirmation for user {}: {}", user.getId(),
                    email == null ? "no email address" : "mail is not configured");
            return;
        }
        MailContent content = templates.passwordChanged(branding.current(), languageOf(user.getId()),
                firstName(user, employee), how, clock.instant(), zoneOf(employee),
                mail.webAdminLink(properties.forgotPath()));
        mail.sendAfterCommit(new OutgoingMail(email, content, "PASSWORD_CHANGED_" + how.name(), UUID.randomUUID()));
    }

    /** The language the person chose in the app, if any. */
    Optional<String> storedLanguage(UUID userId) {
        return preferences.findById(userId).map(UserPreferences::getLanguage);
    }

    String languageOf(UUID userId) {
        return storedLanguage(userId).orElseGet(() -> companySettings.profile().defaultLanguage());
    }

    ZoneId zoneOf(Optional<Employee> employee) {
        return ZoneId.of(employee.map(Employee::getTimeZone)
                .orElseGet(() -> companySettings.profile().defaultTimeZone()));
    }

    private static String firstName(User user, Optional<Employee> employee) {
        return employee.map(Employee::getFirstName)
                .orElseGet(() -> user.getEmail() != null ? user.getEmail() : user.getId().toString());
    }

    static Set<String> roleCodes(User user) {
        return user.getRoles().stream().map(Role::getCode).collect(Collectors.toUnmodifiableSet());
    }
}
