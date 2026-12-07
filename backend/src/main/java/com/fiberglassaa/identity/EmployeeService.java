package com.fiberglassaa.identity;

import com.fiberglassaa.attendance.AttendanceStatusService;
import com.fiberglassaa.attendance.api.AttendanceState;
import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.api.PageResponse;
import com.fiberglassaa.common.api.Pagination;
import com.fiberglassaa.common.api.Search;
import com.fiberglassaa.common.api.TimeZones;
import com.fiberglassaa.common.api.Versions;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.EmployeeAccountCreated;
import com.fiberglassaa.common.events.SessionRevocationReason;
import com.fiberglassaa.common.events.UserSessionsRevoked;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.EmployeeFilter;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.common.security.ScopedPermission;
import com.fiberglassaa.identity.api.AccountSetupState;
import com.fiberglassaa.identity.api.AssignRolesRequest;
import com.fiberglassaa.identity.api.CreateEmployeeRequest;
import com.fiberglassaa.identity.api.EmployeeCreatedResponse;
import com.fiberglassaa.identity.api.EmployeeResponse;
import com.fiberglassaa.identity.api.EmployeeSummaryResponse;
import com.fiberglassaa.identity.api.InvitationDelivery;
import com.fiberglassaa.identity.api.InvitationFilter;
import com.fiberglassaa.identity.api.InvitationResponse;
import com.fiberglassaa.identity.api.OnboardingMethod;
import com.fiberglassaa.identity.api.AccountStatus;
import com.fiberglassaa.identity.api.PasswordResetResponse;
import com.fiberglassaa.identity.api.ResetEmployeePasswordRequest;
import com.fiberglassaa.identity.api.SendInvitationRequest;
import com.fiberglassaa.identity.api.UpdateEmployeeRequest;
import com.fiberglassaa.identity.api.WorkScheduleRef;
import com.fiberglassaa.mail.MailTemplates.PasswordChange;
import com.fiberglassaa.organization.CompanyProfile;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.TeamDirectory;
import com.fiberglassaa.organization.TeamService;
import com.fiberglassaa.scheduling.WorkCalendarService;
import com.fiberglassaa.scheduling.WorkScheduleInfo;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Employee accounts for the admin dashboard. */
@Service
public class EmployeeService {

    private static final Set<String> SORTABLE = Set.of("lastName", "firstName", "employeeNumber", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by("lastName", "firstName");
    private static final UUID NO_ID = new UUID(0, 0);
    private static final int UNKNOWN_PASSWORD_LENGTH = 32;

    private final EmployeeRepository employees;
    private final UserRepository users;
    private final RoleRepository roles;
    private final UserPreferencesRepository preferences;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final TeamDirectory teamDirectory;
    private final TeamService teamService;
    private final WorkCalendarService calendar;
    private final CompanySettingsService companySettings;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final MfaService mfa;
    private final PasswordTokenService passwordTokens;
    private final UserAccountService accounts;
    private final AccountMails accountMails;
    private final AttendanceStatusService attendance;
    private final Clock clock;

    public EmployeeService(EmployeeRepository employees, UserRepository users, RoleRepository roles,
                           UserPreferencesRepository preferences, AccessScope accessScope,
                           CurrentUserProvider currentUser, TeamDirectory teamDirectory, TeamService teamService,
                           WorkCalendarService calendar, CompanySettingsService companySettings,
                           PasswordEncoder passwordEncoder, ApplicationEventPublisher events, AuditService audit,
                           MfaService mfa, PasswordTokenService passwordTokens, UserAccountService accounts,
                           AccountMails accountMails, AttendanceStatusService attendance, Clock clock) {
        this.employees = employees;
        this.users = users;
        this.roles = roles;
        this.preferences = preferences;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.teamDirectory = teamDirectory;
        this.teamService = teamService;
        this.calendar = calendar;
        this.companySettings = companySettings;
        this.passwordEncoder = passwordEncoder;
        this.events = events;
        this.audit = audit;
        this.mfa = mfa;
        this.passwordTokens = passwordTokens;
        this.accounts = accounts;
        this.accountMails = accountMails;
        this.attendance = attendance;
        this.clock = clock;
    }

    /**
     * Employees the caller may read, with their schedule, supervisor and, where the caller may read their attendance,
     * current state: a fixed number of queries per page, whatever its size.
     */
    @Transactional(readOnly = true)
    public PageResponse<EmployeeSummaryResponse> list(@Nullable String search, @Nullable UUID teamId,
                                                      @Nullable Boolean active, @Nullable String role,
                                                      @Nullable InvitationFilter invitation, Pageable pageable) {
        EmployeeFilter filter = accessScope.filterFor(ScopedPermission.EMPLOYEES_READ);
        Pageable page = Pagination.restrictSort(pageable, SORTABLE, DEFAULT_SORT);
        if (filter.isEmpty()) {
            return PageResponse.of(Page.empty(page));
        }
        Set<UUID> teamMembers = teamId == null ? Set.of(NO_ID) : withPlaceholder(teamDirectory.membersOf(List.of(teamId)));
        Page<Employee> result = employees.search(filter.all(), withPlaceholder(filter.employeeIds()), teamId != null,
                teamMembers, active, role == null || role.isBlank() ? null : role.strip(),
                Search.containsPattern(search), invitation == null ? null : invitation.name(), clock.instant(), page);
        List<UUID> ids = result.map(Employee::getId).getContent();
        Map<UUID, IdName> teams = teamDirectory.teamsOf(ids);
        Map<UUID, WorkScheduleInfo> schedules = calendar.schedules(result.stream()
                .map(Employee::getWorkScheduleId).collect(Collectors.toSet()));
        Map<UUID, EmployeeRef> supervisors = firstSupervisors(ids);
        Map<UUID, AttendanceState> states = attendance.currentStates(ids);
        Map<UUID, AccountSetupState> setupStates = passwordTokens.setupStates(result.stream()
                .map(Employee::getUserId).filter(Objects::nonNull).collect(Collectors.toSet()));
        return PageResponse.of(result, employee -> {
            WorkScheduleInfo schedule = schedules.get(employee.getWorkScheduleId());
            return IdentityMapper.summary(employee, teams.get(employee.getId()), schedule == null ? null
                            : new WorkScheduleRef(schedule.id(), schedule.name(), schedule.weeklyMinutes()),
                    supervisors.get(employee.getId()), states.get(employee.getId()),
                    employee.getUserId() == null ? null : setupStates.get(employee.getUserId()));
        });
    }

    /** The first supervisor (by last and first name) of each employee's active team, in two queries. */
    private Map<UUID, EmployeeRef> firstSupervisors(Collection<UUID> employeeIds) {
        Map<UUID, Set<UUID>> supervisorIds = teamDirectory.supervisorsOfAll(employeeIds);
        Map<UUID, Employee> supervisors = new HashMap<>();
        Set<UUID> wanted = new HashSet<>();
        supervisorIds.values().forEach(wanted::addAll);
        if (!wanted.isEmpty()) {
            employees.findAllByIdIn(wanted).forEach(supervisor -> supervisors.put(supervisor.getId(), supervisor));
        }
        Comparator<Employee> byName = Comparator.comparing(Employee::getLastName).thenComparing(Employee::getFirstName);
        Map<UUID, EmployeeRef> result = new HashMap<>();
        supervisorIds.forEach((employeeId, ids) -> ids.stream().map(supervisors::get).filter(Objects::nonNull)
                .min(byName)
                .ifPresent(first -> result.put(employeeId, new EmployeeRef(first.getId(), first.getEmployeeNumber(),
                        first.displayName()))));
        return result;
    }

    @Transactional(readOnly = true)
    public EmployeeResponse get(UUID employeeId) {
        accessScope.require(ScopedPermission.EMPLOYEES_READ, employeeId);
        return toResponse(load(employeeId));
    }

    @Transactional
    public EmployeeCreatedResponse create(CreateEmployeeRequest request) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Instant now = clock.instant();
        String email = normaliseEmail(request.email());
        if (employees.existsByEmployeeNumberIgnoreCase(request.employeeNumber())) {
            throw duplicate("employeeNumber");
        }
        if (email != null && (users.existsByEmailIgnoreCase(email) || employees.existsByEmailIgnoreCase(email))) {
            throw duplicate("email");
        }
        CompanyProfile company = companySettings.profile();
        UUID scheduleId = request.workScheduleId() != null ? request.workScheduleId() : company.defaultWorkScheduleId();
        if (scheduleId == null) {
            throw ApiException.invalidField("workScheduleId", FieldErrorCode.REQUIRED);
        }
        requireSchedule(scheduleId, "workScheduleId");
        List<String> roleCodes = request.roles() == null || request.roles().isEmpty()
                ? List.of(RoleCodes.EMPLOYEE) : request.roles();
        List<Role> resolvedRoles = resolveRoles(roleCodes);
        requireMayGrant(Set.of(), roleCodes);
        boolean invite = request.onboarding() == OnboardingMethod.INVITATION;
        String manualPassword = request.temporaryPassword();
        if (invite && email == null) {
            throw ApiException.invalidField("email", FieldErrorCode.REQUIRED);
        }
        if (invite && manualPassword != null) {
            throw ApiException.invalidField("temporaryPassword", FieldErrorCode.NOT_ALLOWED);
        }
        if (manualPassword != null) {
            accounts.requireAllowedPassword("temporaryPassword", manualPassword, new PasswordRules.Personal(
                    request.employeeNumber().strip(), email, request.firstName().strip(), request.lastName().strip()));
        }

        // Invited employees choose their password through the emailed link; until then nobody knows this one.
        String oneTimePassword = null;
        Instant temporaryPasswordExpiresAt = null;
        User user;
        if (invite) {
            user = users.save(User.awaitingActivation(email, unknownPasswordHash(), now));
        } else {
            oneTimePassword = manualPassword == null ? generatedPassword() : null;
            temporaryPasswordExpiresAt = temporaryPasswordExpiry(now);
            user = users.save(User.withTemporaryPassword(email, passwordEncoder.encode(
                    manualPassword != null ? manualPassword : oneTimePassword), temporaryPasswordExpiresAt, now));
        }
        user.replaceRoles(resolvedRoles, now);
        Employee employee = new Employee(request.employeeNumber().strip(), request.firstName().strip(),
                request.lastName().strip(),
                TimeZones.requireValid(Objects.requireNonNullElse(request.timeZone(), company.defaultTimeZone()), "timeZone"),
                Objects.requireNonNullElse(request.holidayRegion(), company.defaultHolidayRegion()), scheduleId, now);
        employee.updateDetails(employee.getFirstName(), employee.getLastName(), email, blankToNull(request.phone()),
                blankToNull(request.jobTitle()), employee.getTimeZone(), employee.getHolidayRegion(), scheduleId,
                request.hiredOn(), null, now);
        employee.linkUser(user.getId());
        employees.save(employee);
        String language = Objects.requireNonNullElse(request.language(), company.defaultLanguage());
        preferences.save(new UserPreferences(user.getId(), language, now));
        if (request.teamId() != null) {
            teamService.placeMember(request.teamId(), employee.getId());
        }
        events.publishEvent(new EmployeeAccountCreated(employee.getId(), user.getId()));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("employeeNumber", employee.getEmployeeNumber());
        details.put("roles", roleCodes);
        details.put("onboarding", invite ? OnboardingMethod.INVITATION : OnboardingMethod.ONE_TIME_PASSWORD);
        if (!invite) {
            details.put("temporaryPassword", manualPassword != null ? "MANUAL" : "GENERATED");
        }
        audit.record("EMPLOYEE_CREATED", "EMPLOYEE", employee.getId(), employee.getId(), details);
        InvitationResponse invitation = invite
                ? passwordTokens.invite(user, employee, language, InvitationDelivery.EMAIL) : null;
        return new EmployeeCreatedResponse(toResponse(employee), oneTimePassword, temporaryPasswordExpiresAt,
                invitation);
    }

    /**
     * A new activation link for an employee who has not chosen a password yet; an open one stops working, and so
     * does an unused temporary password (one credential at a time). EMAIL sends the welcome email; LINK returns the
     * link once, for the administrator to hand over.
     */
    @Transactional
    public InvitationResponse sendInvitation(UUID employeeId, @Nullable SendInvitationRequest request) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Employee employee = load(employeeId);
        User user = userOf(employee);
        requireMayManageAccount(user);
        if (!employee.isActive() || user.getStatus() != AccountStatus.ACTIVE) {
            throw ApiException.conflict("The employee is deactivated.");
        }
        if (user.getPasswordState() == PasswordState.SET) {
            throw ApiException.conflict("The employee has chosen a password already; reset it instead.");
        }
        InvitationDelivery delivery = request == null ? InvitationDelivery.EMAIL : request.effectiveDelivery();
        if (delivery == InvitationDelivery.EMAIL && PasswordTokenService.emailOf(user, Optional.of(employee)) == null) {
            throw ApiException.invalidField("email", FieldErrorCode.REQUIRED);
        }
        boolean resend = passwordTokens.latestInvitation(user.getId()).isPresent();
        boolean endsTemporaryPassword = user.getPasswordState() == PasswordState.TEMPORARY;
        if (endsTemporaryPassword) {
            user.clearPassword(unknownPasswordHash(), clock.instant());
            events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.PASSWORD_RESET));
        }
        String language = accountMails.languageOf(user.getId());
        InvitationResponse invitation = passwordTokens.invite(user, employee, language, delivery);
        audit.record(delivery == InvitationDelivery.EMAIL ? "INVITATION_SENT" : "INVITATION_LINK_CREATED",
                "EMPLOYEE", employeeId, employeeId,
                Map.of("resend", resend, "temporaryPasswordEnded", endsTemporaryPassword));
        return invitation;
    }

    /** Stops the employee's open invitation link. */
    @Transactional
    public void revokeInvitation(UUID employeeId) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Employee employee = load(employeeId);
        User user = userOf(employee);
        requireMayManageAccount(user);
        if (!passwordTokens.revokeInvitation(user.getId())) {
            throw ApiException.notFound("No open invitation.");
        }
        audit.record("INVITATION_REVOKED", "EMPLOYEE", employeeId, employeeId, Map.of());
    }

    @Transactional
    public EmployeeResponse update(UUID employeeId, UpdateEmployeeRequest request) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Employee employee = load(employeeId);
        Versions.require(employee.getVersion(), request.version());
        Instant now = clock.instant();
        String email = normaliseEmail(request.email());
        if (email != null && !email.equalsIgnoreCase(Objects.requireNonNullElse(employee.getEmail(), ""))
                && (users.existsByEmailIgnoreCase(email) || employees.existsByEmailIgnoreCase(email))) {
            throw duplicate("email");
        }
        if (request.leftOn() != null && request.hiredOn() != null && request.leftOn().isBefore(request.hiredOn())) {
            throw ApiException.invalidField("leftOn", FieldErrorCode.NOT_ALLOWED);
        }
        requireSchedule(request.workScheduleId(), "workScheduleId");
        User user = employee.getUserId() == null ? null : users.findById(employee.getUserId()).orElse(null);
        String addressBefore = user == null ? null : PasswordTokenService.emailOf(user, Optional.of(employee));
        Map<String, Object> changes = new LinkedHashMap<>();
        if (!employee.getWorkScheduleId().equals(request.workScheduleId())) {
            changes.put("workScheduleId", request.workScheduleId());
        }
        if (!employee.getTimeZone().equals(request.timeZone())) {
            changes.put("timeZone", request.timeZone());
        }
        if (!employee.getHolidayRegion().equals(request.holidayRegion())) {
            changes.put("holidayRegion", request.holidayRegion());
        }
        employee.updateDetails(request.firstName().strip(), request.lastName().strip(), email,
                blankToNull(request.phone()), blankToNull(request.jobTitle()),
                TimeZones.requireValid(request.timeZone(), "timeZone"), request.holidayRegion(),
                request.workScheduleId(), request.hiredOn(), request.leftOn(), now);
        if (user != null) {
            user.changeEmail(email, now);
            if (!Objects.equals(normaliseEmail(addressBefore), email)) {
                // A link must not keep working for an address that is no longer the employee's.
                changes.put("email", "CHANGED");
                passwordTokens.revokeAll(user.getId());
            }
        }
        audit.record("EMPLOYEE_UPDATED", "EMPLOYEE", employeeId, employeeId, changes);
        return toResponse(employee);
    }

    @Transactional
    public EmployeeResponse setActive(UUID employeeId, boolean active) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Employee employee = load(employeeId);
        if (!active && employeeId.equals(currentUser.current().employeeId())) {
            throw ApiException.conflict("You cannot deactivate yourself.");
        }
        Instant now = clock.instant();
        employee.setActive(active, now);
        if (employee.getUserId() != null) {
            User user = users.findById(employee.getUserId()).orElseThrow();
            if (active) {
                user.enable(now);
            } else {
                user.disable(now);
                passwordTokens.revokeAll(user.getId());
                events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.ACCOUNT_DISABLED));
            }
        }
        audit.record(active ? "EMPLOYEE_ACTIVATED" : "EMPLOYEE_DEACTIVATED", "EMPLOYEE", employeeId, employeeId,
                Map.of());
        return toResponse(employee);
    }

    /**
     * Gives the employee a new temporary password (generated, or the administrator's own), which they must change
     * at the next sign-in and which expires after {@code temporaryPasswordHours}. Open links stop working and every
     * session ends. When the employee had chosen their own password, they get an email saying an administrator
     * reset it (never the password).
     */
    @Transactional
    public PasswordResetResponse resetPassword(UUID employeeId, @Nullable ResetEmployeePasswordRequest request) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        User user = userOf(load(employeeId));
        requireMayManageAccount(user);
        String manualPassword = request == null ? null : request.temporaryPassword();
        if (manualPassword != null) {
            accounts.requireAllowedPassword("temporaryPassword", manualPassword, accounts.personalWords(user.getId()));
        }
        Instant now = clock.instant();
        PasswordState before = user.getPasswordState();
        String oneTimePassword = manualPassword == null ? generatedPassword() : null;
        Instant expiresAt = temporaryPasswordExpiry(now);
        user.setTemporaryPassword(passwordEncoder.encode(manualPassword != null ? manualPassword : oneTimePassword),
                expiresAt, now);
        passwordTokens.revokeAll(user.getId());
        events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.PASSWORD_RESET));
        audit.record("PASSWORD_RESET", "EMPLOYEE", employeeId, employeeId,
                Map.of("temporaryPassword", manualPassword != null ? "MANUAL" : "GENERATED"));
        if (before == PasswordState.SET) {
            accountMails.sendPasswordChanged(user, PasswordChange.ADMIN_RESET);
        }
        return new PasswordResetResponse(oneTimePassword, expiresAt);
    }

    /**
     * Removes the employee's authenticator and recovery codes and ends their dashboard sessions; the next dashboard
     * sign-in sets it up again where the policy requires it. Mobile sessions are unaffected.
     */
    @Transactional
    public void resetMfa(UUID employeeId) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        User user = userOf(load(employeeId));
        requireMayManageAccount(user);
        if (!mfa.isEnabled(user.getId())) {
            throw ApiException.conflict("Two-step sign-in is not set up.");
        }
        mfa.remove(user.getId());
        events.publishEvent(new UserSessionsRevoked(user.getId(), SessionRevocationReason.MFA_RESET));
        audit.record("MFA_RESET", "EMPLOYEE", employeeId, employeeId, Map.of());
    }

    @Transactional
    public EmployeeResponse assignRoles(UUID employeeId, AssignRolesRequest request) {
        accessScope.require(GlobalPermission.EMPLOYEES_MANAGE);
        Employee employee = load(employeeId);
        if (employeeId.equals(currentUser.current().employeeId())) {
            throw ApiException.conflict("You cannot change your own roles.");
        }
        if (request.version() != null) {
            Versions.require(employee.getVersion(), request.version());
        }
        User user = userOf(employee);
        List<String> wanted = request.roles().stream().map(String::strip).distinct().toList();
        List<Role> resolved = resolveRoles(wanted);
        requireMayGrant(Set.copyOf(IdentityMapper.roleCodes(user)), wanted);
        List<String> before = IdentityMapper.roleCodes(user);
        user.replaceRoles(resolved, clock.instant());
        employee.touch(clock.instant());
        employees.saveAndFlush(employee);
        audit.record("ROLES_ASSIGNED", "EMPLOYEE", employeeId, employeeId, Map.of("before", before, "after", wanted));
        return toResponse(employee);
    }

    private EmployeeResponse toResponse(Employee employee) {
        User user = employee.getUserId() == null ? null : users.findWithRolesById(employee.getUserId()).orElse(null);
        WorkScheduleInfo schedule = calendar.schedule(employee.getWorkScheduleId());
        IdName team = teamDirectory.teamOf(employee.getId()).orElse(null);
        return IdentityMapper.employee(employee, user,
                new WorkScheduleRef(schedule.id(), schedule.name(), schedule.weeklyMinutes()), team,
                teamDirectory.teamsSupervisedBy(employee.getId()), user != null && mfa.isEnabled(user.getId()),
                user == null ? null : passwordTokens.setupState(user),
                user == null ? null : passwordTokens.latestInvitation(user.getId()).orElse(null));
    }

    private Employee load(UUID employeeId) {
        return employees.findById(employeeId).orElseThrow(() -> ApiException.notFound("Employee not found."));
    }

    private User userOf(Employee employee) {
        if (employee.getUserId() == null) {
            throw ApiException.conflict("The employee has no login account.");
        }
        return users.findWithRolesById(employee.getUserId()).orElseThrow();
    }

    private List<Role> resolveRoles(List<String> codes) {
        List<Role> resolved = roles.findByCodeIn(codes);
        if (resolved.size() != new HashSet<>(codes).size()) {
            throw ApiException.invalidField("roles", FieldErrorCode.INVALID);
        }
        return resolved;
    }

    /** Granting or removing SUPER_ADMIN / ADMIN needs a SUPER_ADMIN. */
    private void requireMayGrant(Set<String> before, List<String> after) {
        Set<String> changed = new HashSet<>(before);
        changed.addAll(after);
        changed.removeIf(code -> before.contains(code) && after.contains(code));
        boolean privilegedChange = changed.stream().anyMatch(RoleCodes.PRIVILEGED::contains);
        if (privilegedChange && !currentUser.current().hasRole(RoleCodes.SUPER_ADMIN)) {
            throw ApiException.forbidden();
        }
    }

    /** Only a SUPER_ADMIN may reset the password of an administrator. */
    private void requireMayManageAccount(User user) {
        boolean privileged = user.getRoles().stream().map(Role::getCode).anyMatch(RoleCodes.PRIVILEGED::contains);
        if (privileged && !currentUser.current().hasRole(RoleCodes.SUPER_ADMIN)) {
            throw ApiException.forbidden();
        }
    }

    private void requireSchedule(UUID scheduleId, String field) {
        try {
            calendar.schedule(scheduleId);
        } catch (ApiException notFound) {
            throw ApiException.invalidField(field, FieldErrorCode.INVALID);
        }
    }

    /** A generated temporary password at the company's minimum length. */
    private String generatedPassword() {
        return OneTimePasswords.generate(companySettings.securityPolicy().passwordMinLength());
    }

    /** The hash of a long random password nobody is told: the account cannot be signed in to with it. */
    private String unknownPasswordHash() {
        return passwordEncoder.encode(OneTimePasswords.generate(UNKNOWN_PASSWORD_LENGTH));
    }

    private Instant temporaryPasswordExpiry(Instant now) {
        return now.plus(Duration.ofHours(companySettings.securityPolicy().temporaryPasswordHours()));
    }

    private static ApiException duplicate(String field) {
        return new ApiException(ErrorCode.CONFLICT, "Already in use.",
                List.of(new ApiFieldError(field, FieldErrorCode.NOT_ALLOWED)));
    }

    private static @Nullable String normaliseEmail(@Nullable String email) {
        String value = blankToNull(email);
        return value == null ? null : value.toLowerCase(Locale.ROOT);
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static Set<UUID> withPlaceholder(Set<UUID> ids) {
        return ids.isEmpty() ? Set.of(NO_ID) : ids;
    }
}
