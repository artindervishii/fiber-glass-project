package com.fiberglassaa.identity;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.events.MailDeliveryReported;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.identity.PasswordToken.DeliveryStatus;
import com.fiberglassaa.identity.api.AccountStatus;
import com.fiberglassaa.identity.api.InvitationResponse;
import com.fiberglassaa.identity.api.InvitationStatus;
import com.fiberglassaa.identity.api.PasswordTokenInfoResponse;
import com.fiberglassaa.identity.api.PasswordTokenPurpose;
import com.fiberglassaa.mail.MailContent;
import com.fiberglassaa.mail.MailService;
import com.fiberglassaa.mail.MailTemplates;
import com.fiberglassaa.mail.OutgoingMail;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Emailed set-password links: "forgot password" resets and employee invitations. A link works once, for a limited
 * time, and only the newest of its kind works. Setting a password with it ends every session of the account.
 */
@Service
public class PasswordTokenService {

    private static final Logger log = LoggerFactory.getLogger(PasswordTokenService.class);
    private static final Duration KEEP_EXPIRED_RESETS = Duration.ofDays(30);

    private final PasswordTokenRepository tokens;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final UserPreferencesRepository preferences;
    private final CompanySettingsService companySettings;
    private final MailService mail;
    private final MailTemplates templates;
    private final PasswordTokenProperties properties;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final CurrentUserProvider currentUser;
    private final Clock clock;

    public PasswordTokenService(PasswordTokenRepository tokens, UserRepository users, EmployeeRepository employees,
                                UserPreferencesRepository preferences, CompanySettingsService companySettings,
                                MailService mail, MailTemplates templates, PasswordTokenProperties properties,
                                PasswordEncoder passwordEncoder,
                                ApplicationEventPublisher events, AuditService audit,
                                CurrentUserProvider currentUser, Clock clock) {
        this.tokens = tokens;
        this.users = users;
        this.employees = employees;
        this.preferences = preferences;
        this.companySettings = companySettings;
        this.mail = mail;
        this.templates = templates;
        this.properties = properties;
        this.passwordEncoder = passwordEncoder;
        this.events = events;
        this.audit = audit;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /**
     * "Forgot password": emails a reset link when the login belongs to an active account with an email address.
     * The caller answers the same in every case, so nothing about the account is revealed.
     */
    @Transactional
    public void requestReset(String normalisedLogin, @Nullable String language) {
        Optional<User> found = findUser(normalisedLogin);
        if (found.isEmpty()) {
            return;
        }
        User user = found.get();
        Optional<Employee> employee = employees.findByUserId(user.getId());
        if (!active(user, employee)) {
            log.info("Password reset requested for inactive user {}; nothing sent", user.getId());
            return;
        }
        String email = emailOf(user, employee);
        if (email == null) {
            log.info("Password reset requested for user {} without an email address; nothing sent", user.getId());
            return;
        }
        Instant now = clock.instant();
        long recent = tokens.countByUserIdAndPurposeAndCreatedAtAfter(user.getId(), PasswordTokenPurpose.PASSWORD_RESET,
                now.minus(Duration.ofHours(1)));
        if (recent >= properties.maxResetsPerHour()) {
            log.info("Password reset limit reached for user {}; nothing sent", user.getId());
            return;
        }
        tokens.revokeOpen(user.getId(), PasswordTokenPurpose.PASSWORD_RESET, now);
        String emailLanguage = preferences.findById(user.getId()).map(UserPreferences::getLanguage)
                .orElseGet(() -> language != null ? language : companySettings.profile().defaultLanguage());
        issue(user, employee, PasswordTokenPurpose.PASSWORD_RESET, email, emailLanguage, now, properties.resetTtl(),
                null);
        audit.record("PASSWORD_RESET_REQUESTED", "USER", user.getId(), employee.map(Employee::getId).orElse(null),
                Map.of());
    }

    /** What a link is for, so the page can greet the person; AUTH_RESET_TOKEN_INVALID for a dead link. */
    @Transactional(readOnly = true)
    public PasswordTokenInfoResponse tokenInfo(String token) {
        Instant now = clock.instant();
        PasswordToken link = tokens.findByTokenHash(LinkTokens.sha256(token)).filter(found -> found.usable(now))
                .orElseThrow(PasswordTokenService::invalid);
        User user = users.findById(link.getUserId()).orElseThrow(PasswordTokenService::invalid);
        Optional<Employee> employee = employees.findByUserId(user.getId());
        if (!active(user, employee)) {
            throw invalid();
        }
        return new PasswordTokenInfoResponse(link.getPurpose(), link.getExpiresAt(), displayName(user, employee),
                loginOf(user, employee), companySettings.securityPolicy().passwordMinLength());
    }

    /**
     * Sets the password chosen through a link. Lifts a forced change and a temporary lock, spends every other
     * open link of the account and ends all its sessions.
     */
    @Transactional
    public void setPassword(String token, String newPassword) {
        Instant now = clock.instant();
        PasswordToken link = tokens.findByHashForUpdate(LinkTokens.sha256(token)).filter(found -> found.usable(now))
                .orElseThrow(PasswordTokenService::invalid);
        User user = users.findById(link.getUserId()).orElseThrow(PasswordTokenService::invalid);
        Optional<Employee> employee = employees.findByUserId(user.getId());
        if (!active(user, employee)) {
            throw invalid();
        }
        if (newPassword.length() < companySettings.securityPolicy().passwordMinLength()) {
            throw ApiException.invalidField("newPassword", FieldErrorCode.TOO_SHORT);
        }
        link.use(now);
        user.changePassword(passwordEncoder.encode(newPassword), false, now);
        tokens.revokeOpen(user.getId(), now);
        events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.PASSWORD_RESET));
        boolean invitation = link.getPurpose() == PasswordTokenPurpose.INVITATION;
        audit.record(invitation ? "INVITATION_ACCEPTED" : "PASSWORD_RESET_COMPLETED", "USER", user.getId(),
                employee.map(Employee::getId).orElse(null), Map.of());
        log.info("Password set through a {} link for user {}", link.getPurpose(), user.getId());
    }

    /** Emails a new invitation link (older open invitations stop working). The caller checks permissions. */
    InvitationResponse invite(User user, Employee employee, String email, String language) {
        Instant now = clock.instant();
        tokens.revokeOpen(user.getId(), PasswordTokenPurpose.INVITATION, now);
        UUID createdBy = currentUser.find().map(CurrentUser::userId).orElse(null);
        PasswordToken link = issue(user, Optional.of(employee), PasswordTokenPurpose.INVITATION, email, language, now,
                properties.invitationTtl(), createdBy);
        return invitationResponse(link, now);
    }

    /** The newest invitation of an account, whatever became of it; empty when it never had one. */
    @Transactional(readOnly = true)
    public Optional<InvitationResponse> latestInvitation(UUID userId) {
        Instant now = clock.instant();
        return tokens.findFirstByUserIdAndPurposeOrderByCreatedAtDesc(userId, PasswordTokenPurpose.INVITATION)
                .map(link -> invitationResponse(link, now));
    }

    /** Stops the open invitation link; false when there was none. */
    boolean revokeInvitation(UUID userId) {
        return tokens.revokeOpen(userId, PasswordTokenPurpose.INVITATION, clock.instant()) > 0;
    }

    /** Stops every open link of the account (deactivation, or an admin handing out a one-time password). */
    void revokeAll(UUID userId) {
        tokens.revokeOpen(userId, clock.instant());
    }

    /** Records whether the email of a link left (from the mail module's sending thread). */
    @EventListener
    @Transactional
    public void onMailDelivery(MailDeliveryReported event) {
        DeliveryStatus status = event.status() == MailDeliveryReported.Status.SENT
                ? DeliveryStatus.SENT : DeliveryStatus.FAILED;
        tokens.reportDelivery(event.reference(), status, clock.instant());
    }

    /** Deletes reset links that expired more than 30 days ago. */
    @Scheduled(cron = "${app.password-tokens.cleanup-cron:0 40 3 * * *}")
    @Transactional
    public void deleteExpiredResets() {
        int deleted = tokens.deleteExpiredBefore(PasswordTokenPurpose.PASSWORD_RESET,
                clock.instant().minus(KEEP_EXPIRED_RESETS));
        if (deleted > 0) {
            log.info("Deleted {} expired password-reset links", deleted);
        }
    }

    private PasswordToken issue(User user, Optional<Employee> employee, PasswordTokenPurpose purpose, String email,
                                String language, Instant now, Duration ttl, @Nullable UUID createdBy) {
        String token = LinkTokens.newToken();
        boolean sending = mail.configured();
        Instant expiresAt = now.plus(ttl);
        PasswordToken link = tokens.save(new PasswordToken(user.getId(), purpose, LinkTokens.sha256(token), email,
                language, now, expiresAt, sending ? DeliveryStatus.PENDING : DeliveryStatus.NOT_SENT, createdBy));
        if (!sending) {
            log.info("Mail is not configured: {} link {} was created but not emailed", purpose, link.getId());
            return link;
        }
        String company = companySettings.profile().companyName();
        String name = displayName(user, employee);
        MailContent content = purpose == PasswordTokenPurpose.PASSWORD_RESET
                ? templates.passwordReset(language, name, company, mail.webAdminLink(properties.resetPath(), token),
                        ttl.toMinutes())
                : templates.invitation(language, name, company, loginOf(user, employee),
                        mail.webAdminLink(properties.invitationPath(), token), expiresAt, zoneOf(employee));
        mail.sendAfterCommit(new OutgoingMail(email, content, purpose.name(), link.getId()));
        return link;
    }

    private static InvitationResponse invitationResponse(PasswordToken link, Instant now) {
        InvitationStatus status = link.invitationStatus(now);
        return new InvitationResponse(status, link.getSentTo(), link.getCreatedAt(), link.getExpiresAt(),
                link.getUsedAt(), link.getDeliveryStatus() == DeliveryStatus.SENT);
    }

    private Optional<User> findUser(String normalisedLogin) {
        if (normalisedLogin.contains("@")) {
            return users.findByEmailIgnoreCase(normalisedLogin);
        }
        return employees.findByEmployeeNumberIgnoreCase(normalisedLogin).map(Employee::getUserId)
                .flatMap(users::findById);
    }

    private ZoneId zoneOf(Optional<Employee> employee) {
        return ZoneId.of(employee.map(Employee::getTimeZone).orElseGet(() -> companySettings.profile().defaultTimeZone()));
    }

    /** The address a link goes to: the login email, else the employee's contact email. */
    static @Nullable String emailOf(User user, Optional<Employee> employee) {
        if (user.getEmail() != null) {
            return user.getEmail();
        }
        return employee.map(Employee::getEmail).orElse(null);
    }

    private static boolean active(User user, Optional<Employee> employee) {
        return user.getStatus() == AccountStatus.ACTIVE && employee.map(Employee::isActive).orElse(true);
    }

    private static String displayName(User user, Optional<Employee> employee) {
        return employee.map(Employee::displayName)
                .orElseGet(() -> user.getEmail() != null ? user.getEmail() : user.getId().toString());
    }

    private static String loginOf(User user, Optional<Employee> employee) {
        if (user.getEmail() != null) {
            return user.getEmail();
        }
        return employee.map(Employee::getEmployeeNumber).orElse(user.getId().toString());
    }

    private static ApiException invalid() {
        return new ApiException(ErrorCode.AUTH_RESET_TOKEN_INVALID);
    }
}
