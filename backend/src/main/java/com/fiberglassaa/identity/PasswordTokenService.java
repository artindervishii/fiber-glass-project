package com.fiberglassaa.identity;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.MailDeliveryReported;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.identity.api.AccountSetupState;
import com.fiberglassaa.identity.api.AccountStatus;
import com.fiberglassaa.identity.api.DeliveryStatus;
import com.fiberglassaa.identity.api.InvitationDelivery;
import com.fiberglassaa.identity.api.InvitationResponse;
import com.fiberglassaa.identity.api.InvitationStatus;
import com.fiberglassaa.identity.api.PasswordTokenInfoResponse;
import com.fiberglassaa.identity.api.PasswordTokenPurpose;
import com.fiberglassaa.mail.MailTemplates.PasswordChange;
import com.fiberglassaa.organization.CompanySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Set-password links: "forgot password" resets and activation links (invitations). A link works once, for a
 * limited time, and only the newest of its kind works. Setting a password with it ends every session of the
 * account. The token itself is never stored or logged, only its hash.
 */
@Service
public class PasswordTokenService {

    private static final Logger log = LoggerFactory.getLogger(PasswordTokenService.class);
    private static final Duration KEEP_EXPIRED_RESETS = Duration.ofDays(30);
    private static final Duration INVITATION_WINDOW = Duration.ofHours(1);

    private final PasswordTokenRepository tokens;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final UserAccountService accounts;
    private final CompanySettingsService companySettings;
    private final AccessService access;
    private final AccountMails mails;
    private final PasswordTokenProperties properties;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final CurrentUserProvider currentUser;
    private final Clock clock;

    public PasswordTokenService(PasswordTokenRepository tokens, UserRepository users, EmployeeRepository employees,
                                UserAccountService accounts, CompanySettingsService companySettings,
                                AccessService access, AccountMails mails, PasswordTokenProperties properties,
                                PasswordEncoder passwordEncoder, ApplicationEventPublisher events, AuditService audit,
                                CurrentUserProvider currentUser, Clock clock) {
        this.tokens = tokens;
        this.users = users;
        this.employees = employees;
        this.accounts = accounts;
        this.companySettings = companySettings;
        this.access = access;
        this.mails = mails;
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
        String emailLanguage = preferredLanguage(user.getId(), language);
        String token = LinkTokens.newToken();
        Duration validity = properties.resetTtl();
        boolean sending = mails.configured();
        PasswordToken link = tokens.save(new PasswordToken(user.getId(), PasswordTokenPurpose.PASSWORD_RESET,
                LinkTokens.sha256(token), email, emailLanguage, now, now.plus(validity),
                sending ? DeliveryStatus.PENDING : DeliveryStatus.NOT_SENT, null));
        if (sending) {
            mails.sendReset(user, employee, email, emailLanguage, token, link.getExpiresAt(), validity, link.getId());
        } else {
            log.info("Mail is not configured: reset link {} was created but not emailed", link.getId());
        }
        audit.record("PASSWORD_RESET_REQUESTED", "USER", user.getId(), employee.map(Employee::getId).orElse(null),
                Map.of());
    }

    /** How long a reset link works. */
    public Duration resetLinkValidity() {
        return properties.resetTtl();
    }

    /** What a link is for, so the page can greet the person; AUTH_RESET_TOKEN_INVALID for a dead link. */
    @Transactional(readOnly = true)
    public PasswordTokenInfoResponse tokenInfo(String token) {
        Instant now = clock.instant();
        PasswordToken link = tokens.findByTokenHash(LinkTokens.sha256(token)).filter(found -> found.usable(now))
                .orElseThrow(PasswordTokenService::invalid);
        User user = users.findWithRolesById(link.getUserId()).orElseThrow(PasswordTokenService::invalid);
        Optional<Employee> employee = employees.findByUserId(user.getId());
        if (!active(user, employee)) {
            throw invalid();
        }
        return new PasswordTokenInfoResponse(link.getPurpose(), link.getExpiresAt(), displayName(user, employee),
                loginOf(user, employee), companySettings.securityPolicy().passwordMinLength(),
                PasswordRules.MAX_LENGTH, employee.map(Employee::getEmployeeNumber).orElse(null),
                companySettings.profile().companyName(), access.opensDashboard(AccountMails.roleCodes(user)));
    }

    /**
     * Sets the password chosen through a link. Lifts a forced change, a temporary password and a temporary lock,
     * spends every other open link of the account and ends all its sessions. After a reset of a password the person
     * had chosen, a confirmation email follows.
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
        accounts.requireAllowedPassword("newPassword", newPassword, accounts.personalWords(user.getId()));
        PasswordState before = user.getPasswordState();
        link.use(now);
        user.setOwnPassword(passwordEncoder.encode(newPassword), now);
        tokens.revokeOpen(user.getId(), now);
        events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.PASSWORD_RESET));
        boolean invitation = link.getPurpose() == PasswordTokenPurpose.INVITATION;
        audit.record(invitation ? "INVITATION_ACCEPTED" : "PASSWORD_RESET_COMPLETED", "USER", user.getId(),
                employee.map(Employee::getId).orElse(null), Map.of());
        log.info("Password set through a {} link for user {}", link.getPurpose(), user.getId());
        if (!invitation && before == PasswordState.SET) {
            mails.sendPasswordChanged(user, PasswordChange.RESET);
        }
    }

    /**
     * A new activation link; older open ones stop working. EMAIL queues the welcome email (the caller makes sure
     * there is an address); LINK returns the link once, for the administrator to hand over. RATE_LIMITED after
     * {@code maxInvitationsPerHour} links within an hour. The caller checks permissions.
     */
    InvitationResponse invite(User user, Employee employee, String language, InvitationDelivery delivery) {
        Instant now = clock.instant();
        requireInvitationAllowed(user.getId(), now);
        tokens.revokeOpen(user.getId(), PasswordTokenPurpose.INVITATION, now);
        UUID createdBy = currentUser.find().map(CurrentUser::userId).orElse(null);
        Instant expiresAt = now.plus(Duration.ofHours(companySettings.securityPolicy().invitationValidityHours()));
        String token = LinkTokens.newToken();
        if (delivery == InvitationDelivery.LINK) {
            PasswordToken link = tokens.save(new PasswordToken(user.getId(), PasswordTokenPurpose.INVITATION,
                    LinkTokens.sha256(token), null, language, now, expiresAt, DeliveryStatus.MANUAL, createdBy));
            return invitationResponse(link, now, mails.invitationLink(token));
        }
        String email = emailOf(user, Optional.of(employee));
        if (email == null) {
            throw ApiException.invalidField("email", FieldErrorCode.REQUIRED);
        }
        boolean sending = mails.configured();
        PasswordToken link = tokens.save(new PasswordToken(user.getId(), PasswordTokenPurpose.INVITATION,
                LinkTokens.sha256(token), email, language, now, expiresAt,
                sending ? DeliveryStatus.PENDING : DeliveryStatus.NOT_SENT, createdBy));
        if (sending) {
            mails.sendInvitation(user, employee, email, language, token, expiresAt, link.getId());
        } else {
            log.info("Mail is not configured: activation link {} was created but not emailed", link.getId());
        }
        return invitationResponse(link, now, null);
    }

    /** The newest invitation of an account, whatever became of it; empty when it never had one. */
    @Transactional(readOnly = true)
    public Optional<InvitationResponse> latestInvitation(UUID userId) {
        Instant now = clock.instant();
        return tokens.findFirstByUserIdAndPurposeOrderByCreatedAtDesc(userId, PasswordTokenPurpose.INVITATION)
                .map(link -> invitationResponse(link, now, null));
    }

    /** How far the account is set up. */
    @Transactional(readOnly = true)
    public AccountSetupState setupState(User user) {
        Optional<PasswordToken> invitation = user.getPasswordState() == PasswordState.UNSET
                ? tokens.findFirstByUserIdAndPurposeOrderByCreatedAtDesc(user.getId(), PasswordTokenPurpose.INVITATION)
                : Optional.empty();
        return setupState(user, invitation.orElse(null), clock.instant());
    }

    /** The setup state of several accounts at once (a page of the employee list), keyed by user ID. */
    @Transactional(readOnly = true)
    public Map<UUID, AccountSetupState> setupStates(Collection<UUID> userIds) {
        if (userIds.isEmpty()) {
            return Map.of();
        }
        Instant now = clock.instant();
        List<User> found = users.findAllById(userIds);
        List<UUID> unset = found.stream().filter(user -> user.getPasswordState() == PasswordState.UNSET)
                .map(User::getId).toList();
        Map<UUID, PasswordToken> invitations = unset.isEmpty() ? Map.of()
                : tokens.findLatestInvitations(unset).stream()
                        .collect(Collectors.toMap(PasswordToken::getUserId, Function.identity(), (a, b) -> a));
        Map<UUID, AccountSetupState> states = new HashMap<>();
        for (User user : found) {
            states.put(user.getId(), setupState(user, invitations.get(user.getId()), now));
        }
        return states;
    }

    /** Stops the open invitation link; false when there was none. */
    boolean revokeInvitation(UUID userId) {
        return tokens.revokeOpen(userId, PasswordTokenPurpose.INVITATION, clock.instant()) > 0;
    }

    /**
     * Stops every open link of the account: deactivation, a new temporary password, or a changed email address
     * (a link must not keep working for the old address).
     */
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

    /**
     * Marks emails that are still PENDING long after their link was made as FAILED, so the dashboard offers to
     * send them again. This happens when the server stopped before the email left. Runs at start-up and every five
     * minutes.
     */
    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(fixedDelayString = "${app.mail.stale-check-interval:PT5M}",
            initialDelayString = "${app.mail.stale-check-interval:PT5M}")
    @Transactional
    public void failStaleDeliveries() {
        Instant now = clock.instant();
        int failed = tokens.failPendingCreatedBefore(now.minus(mails.pendingTimeout()), now);
        if (failed > 0) {
            log.warn("{} link emails were still unsent after {}; marked as failed", failed, mails.pendingTimeout());
        }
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

    private void requireInvitationAllowed(UUID userId, Instant now) {
        Instant windowStart = now.minus(INVITATION_WINDOW);
        long recent = tokens.countByUserIdAndPurposeAndCreatedAtAfter(userId, PasswordTokenPurpose.INVITATION,
                windowStart);
        if (recent < properties.maxInvitationsPerHour()) {
            return;
        }
        long waitSeconds = tokens.findFirstByUserIdAndPurposeAndCreatedAtAfterOrderByCreatedAtAsc(userId,
                        PasswordTokenPurpose.INVITATION, windowStart)
                .map(oldest -> Duration.between(now, oldest.getCreatedAt().plus(INVITATION_WINDOW)).toSeconds() + 1)
                .orElse(INVITATION_WINDOW.toSeconds());
        throw ApiException.retryAfter(ErrorCode.RATE_LIMITED, Math.max(1, waitSeconds));
    }

    private static AccountSetupState setupState(User user, @Nullable PasswordToken invitation, Instant now) {
        return switch (user.getPasswordState()) {
            case SET -> AccountSetupState.ACTIVE;
            case TEMPORARY -> user.temporaryPasswordExpired(now)
                    ? AccountSetupState.TEMPORARY_PASSWORD_EXPIRED : AccountSetupState.TEMPORARY_PASSWORD;
            case UNSET -> invitation != null && invitation.invitationStatus(now) == InvitationStatus.PENDING
                    ? AccountSetupState.INVITATION_PENDING : AccountSetupState.INVITATION_EXPIRED;
        };
    }

    private static InvitationResponse invitationResponse(PasswordToken link, Instant now,
                                                         @Nullable String activationUrl) {
        DeliveryStatus delivery = link.getDeliveryStatus();
        return new InvitationResponse(link.invitationStatus(now), link.getSentTo(), link.getCreatedAt(),
                link.getExpiresAt(), link.getUsedAt(), delivery == DeliveryStatus.SENT, delivery,
                link.getDeliveryUpdatedAt(), activationUrl);
    }

    private String preferredLanguage(UUID userId, @Nullable String requested) {
        return mails.storedLanguage(userId)
                .orElseGet(() -> requested != null ? requested : companySettings.profile().defaultLanguage());
    }

    private Optional<User> findUser(String normalisedLogin) {
        if (normalisedLogin.contains("@")) {
            return users.findByEmailIgnoreCase(normalisedLogin);
        }
        return employees.findByEmployeeNumberIgnoreCase(normalisedLogin).map(Employee::getUserId)
                .flatMap(users::findById);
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
