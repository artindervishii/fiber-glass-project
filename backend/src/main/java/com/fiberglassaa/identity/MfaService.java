package com.fiberglassaa.identity;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.api.MfaSetupResponse;
import com.fiberglassaa.identity.api.MfaStatusResponse;
import com.fiberglassaa.identity.api.RecoveryCodesResponse;
import com.fiberglassaa.organization.CompanySettingsService;
import com.fiberglassaa.organization.api.MfaRequirement;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Two-step sign-in with an authenticator app: setup, confirmation, recovery codes, and the code checks of a
 * dashboard sign-in. Secrets are encrypted at rest; recovery codes are stored hashed.
 */
@Service
public class MfaService {

    private static final Logger log = LoggerFactory.getLogger(MfaService.class);
    private static final int SECRET_BYTES = 20;
    /** One step either side of now: tolerates 30 s of clock drift between phone and server. */
    private static final int WINDOW = 1;
    /** Permissions that make an account privileged (administration or HR) for {@link MfaRequirement#PRIVILEGED}. */
    private static final Set<String> PRIVILEGED_PERMISSIONS = Set.of(GlobalPermission.EMPLOYEES_MANAGE.code(),
            GlobalPermission.ROLES_MANAGE.code(), GlobalPermission.SETTINGS_MANAGE.code(),
            GlobalPermission.AUDIT_READ.code());
    private static final List<String> PRIVILEGED_PREFIXES = List.of("leave.balances.manage.",
            "documents.medical.read.");

    private final UserMfaRepository mfa;
    private final RecoveryCodeRepository recoveryCodes;
    private final UserRepository users;
    private final EmployeeRepository employees;
    private final RolePermissionService rolePermissions;
    private final CompanySettingsService companySettings;
    private final SecretCipher cipher;
    private final MfaProperties properties;
    private final CurrentUserProvider currentUser;
    private final AuditService audit;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public MfaService(UserMfaRepository mfa, RecoveryCodeRepository recoveryCodes, UserRepository users,
                      EmployeeRepository employees, RolePermissionService rolePermissions,
                      CompanySettingsService companySettings, SecretCipher cipher, MfaProperties properties,
                      CurrentUserProvider currentUser, AuditService audit, Clock clock) {
        this.mfa = mfa;
        this.recoveryCodes = recoveryCodes;
        this.users = users;
        this.employees = employees;
        this.rolePermissions = rolePermissions;
        this.companySettings = companySettings;
        this.cipher = cipher;
        this.properties = properties;
        this.currentUser = currentUser;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MfaStatusResponse myStatus() {
        CurrentUser user = currentUser.current();
        UserMfa current = mfa.findById(user.userId()).orElse(null);
        boolean enabled = current != null && current.enabled();
        return new MfaStatusResponse(enabled, requiredForPermissions(user.permissions()),
                enabled ? current.getEnabledAt() : null,
                enabled ? (int) recoveryCodes.countByUserIdAndUsedAtIsNull(user.userId()) : 0);
    }

    /** A new secret waiting for confirmation; replaces an unconfirmed one. */
    @Transactional
    public MfaSetupResponse startMySetup() {
        CurrentUser user = currentUser.current();
        Instant now = clock.instant();
        UserMfa current = mfa.findForUpdate(user.userId()).orElseGet(() -> mfa.save(new UserMfa(user.userId(), now)));
        if (current.enabled()) {
            throw ApiException.conflict("Two-step sign-in is already on.");
        }
        byte[] secret = new byte[SECRET_BYTES];
        random.nextBytes(secret);
        current.startSetup(cipher.encrypt(secret), now);
        String encoded = Base32.encode(secret);
        String accountName = accountName(user.userId());
        return new MfaSetupResponse(encoded, otpauthUri(encoded, accountName), properties.issuer(), accountName,
                Totp.ALGORITHM, Totp.DIGITS, Totp.PERIOD_SECONDS);
    }

    /** Turns two-step sign-in on with a code from the new authenticator; returns the first recovery codes. */
    @Transactional
    public RecoveryCodesResponse confirmMySetup(String code) {
        CurrentUser user = currentUser.current();
        Instant now = clock.instant();
        UserMfa current = mfa.findForUpdate(user.userId())
                .filter(found -> found.getPendingCiphertext() != null)
                .orElseThrow(() -> ApiException.conflict("Start the setup first."));
        if (current.enabled()) {
            throw ApiException.conflict("Two-step sign-in is already on.");
        }
        OptionalLong step = Totp.match(cipher.decrypt(current.getPendingCiphertext()), code, Totp.step(now), WINDOW,
                Long.MIN_VALUE);
        if (step.isEmpty()) {
            throw ApiException.invalidField("code", FieldErrorCode.INVALID);
        }
        current.confirm(step.getAsLong(), now);
        RecoveryCodesResponse codes = replaceRecoveryCodes(user.userId(), now);
        audit.record("MFA_ENABLED", "USER", user.userId(), user.employeeId(), Map.of());
        log.info("Two-step sign-in enabled for user {}", user.userId());
        return codes;
    }

    @Transactional
    public RecoveryCodesResponse regenerateMyRecoveryCodes(String code) {
        CurrentUser user = currentUser.current();
        Instant now = clock.instant();
        requireCurrentCode(user.userId(), code, now);
        RecoveryCodesResponse codes = replaceRecoveryCodes(user.userId(), now);
        audit.record("MFA_RECOVERY_CODES_REGENERATED", "USER", user.userId(), user.employeeId(), Map.of());
        return codes;
    }

    @Transactional
    public void disableMine(String code) {
        CurrentUser user = currentUser.current();
        if (requiredForPermissions(user.permissions())) {
            throw ApiException.forbidden();
        }
        requireCurrentCode(user.userId(), code, clock.instant());
        remove(user.userId());
        audit.record("MFA_DISABLED", "USER", user.userId(), user.employeeId(), Map.of());
        log.info("Two-step sign-in disabled by user {}", user.userId());
    }

    @Transactional(readOnly = true)
    public boolean isEnabled(UUID userId) {
        return mfa.findById(userId).map(UserMfa::enabled).orElse(false);
    }

    @Transactional(readOnly = true)
    public Set<UUID> enabledAmong(Collection<UUID> userIds) {
        return userIds.isEmpty() ? Set.of() : new HashSet<>(mfa.findEnabledUserIds(userIds));
    }

    /** Whether the company policy requires two-step sign-in for an account with these roles. */
    public boolean isRequired(Collection<String> roleCodes) {
        return requiredForPermissions(rolePermissions.permissionsForRoles(roleCodes));
    }

    /**
     * Checks a code of the second sign-in step. Accepted codes are spent: the row is locked, so a code works once
     * even under concurrent requests.
     */
    @Transactional
    public boolean verifyLoginCode(UUID userId, String code) {
        Instant now = clock.instant();
        UserMfa current = mfa.findForUpdate(userId).filter(UserMfa::enabled).orElse(null);
        if (current == null) {
            return false;
        }
        OptionalLong step = Totp.match(cipher.decrypt(current.getSecretCiphertext()), code, Totp.step(now), WINDOW,
                current.lastUsedStepOrMin());
        step.ifPresent(used -> current.useStep(used, now));
        return step.isPresent();
    }

    /**
     * Spends a recovery code instead of an authenticator code (the account row is locked, so a code works once).
     * Each use is audited: it usually means the phone is lost.
     */
    @Transactional
    public boolean useRecoveryCode(UUID userId, String code) {
        if (mfa.findForUpdate(userId).filter(UserMfa::enabled).isEmpty()) {
            return false;
        }
        Optional<RecoveryCode> found = recoveryCodes.findByUserIdAndCodeHashAndUsedAtIsNull(userId,
                RecoveryCodes.hash(code));
        if (found.isEmpty()) {
            return false;
        }
        long left = recoveryCodes.countByUserIdAndUsedAtIsNull(userId) - 1;
        found.get().use(clock.instant());
        audit.record("MFA_RECOVERY_CODE_USED", "USER", userId,
                employees.findByUserId(userId).map(Employee::getId).orElse(null), Map.of("remaining", left));
        log.info("User {} used a recovery code", userId);
        return true;
    }

    /** Removes the authenticator and recovery codes (admin reset, or the account turning it off). */
    void remove(UUID userId) {
        recoveryCodes.deleteByUser(userId);
        mfa.deleteByUser(userId);
    }

    private void requireCurrentCode(UUID userId, String code, Instant now) {
        UserMfa current = mfa.findForUpdate(userId).filter(UserMfa::enabled)
                .orElseThrow(() -> ApiException.conflict("Two-step sign-in is off."));
        OptionalLong step = Totp.match(cipher.decrypt(current.getSecretCiphertext()), code, Totp.step(now), WINDOW,
                current.lastUsedStepOrMin());
        if (step.isEmpty()) {
            throw ApiException.invalidField("code", FieldErrorCode.INVALID);
        }
        current.useStep(step.getAsLong(), now);
    }

    private RecoveryCodesResponse replaceRecoveryCodes(UUID userId, Instant now) {
        recoveryCodes.deleteByUser(userId);
        List<String> codes = new ArrayList<>(properties.recoveryCodes());
        Set<String> hashes = new HashSet<>();
        while (codes.size() < properties.recoveryCodes()) {
            String code = RecoveryCodes.generate();
            if (hashes.add(RecoveryCodes.hash(code))) {
                codes.add(code);
                recoveryCodes.save(new RecoveryCode(userId, RecoveryCodes.hash(code), now));
            }
        }
        return new RecoveryCodesResponse(List.copyOf(codes), now);
    }

    private boolean requiredForPermissions(Set<String> permissions) {
        MfaRequirement requirement = companySettings.securityPolicy().mfaRequirement();
        return switch (requirement) {
            case OFF -> false;
            case PRIVILEGED -> permissions.stream().anyMatch(code -> PRIVILEGED_PERMISSIONS.contains(code)
                    || PRIVILEGED_PREFIXES.stream().anyMatch(code::startsWith));
            case ALL_DASHBOARD_USERS -> AccessService.canUseDashboard(AccessService.effectivePermissions(permissions));
        };
    }

    private String accountName(UUID userId) {
        @Nullable String email = users.findById(userId).map(User::getEmail).orElse(null);
        if (email != null) {
            return email;
        }
        return employees.findByUserId(userId).map(Employee::getEmployeeNumber).orElse(userId.toString());
    }

    private String otpauthUri(String secret, String accountName) {
        String issuer = properties.issuer();
        String label = encode(issuer) + ":" + encode(accountName);
        return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + encode(issuer)
                + "&algorithm=" + Totp.ALGORITHM + "&digits=" + Totp.DIGITS + "&period=" + Totp.PERIOD_SECONDS;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
