package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.identity.MfaTestCodes;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Two-step sign-in for dashboard (WEB) sign-ins; the app (MOBILE) signs in exactly as before. */
@IntegrationTest
class MfaFlowTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void restorePolicy() {
        jdbc.update("update company_settings set mfa_requirement = 'PRIVILEGED'");
    }

    @Test
    void aPrivilegedDashboardUserSetsUpTheAuthenticatorThenSignsInWithACode() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");

        Map<?, ?> first = body(login(hr, "browser-1", "WEB").andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(true)));
        String restricted = (String) first.get("accessToken");
        mvc.perform(get("/api/v1/me").header("Authorization", TestTokens.bearer(restricted)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_SETUP_REQUIRED"))
                .andExpect(jsonPath("$.mfaChallengeToken").doesNotExist());
        mvc.perform(get("/api/v1/auth/mfa").header("Authorization", TestTokens.bearer(restricted)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.required").value(true))
                .andExpect(jsonPath("$.enabledAt").doesNotExist());

        Map<?, ?> setup = body(authed(post("/api/v1/auth/mfa/setup"), restricted).andExpect(status().isOk())
                .andExpect(jsonPath("$.issuer").value("fiberglass-aa"))
                .andExpect(jsonPath("$.accountName").value(hr.email()))
                .andExpect(jsonPath("$.digits").value(6))
                .andExpect(jsonPath("$.periodSeconds").value(30)));
        String secret = (String) setup.get("secret");
        assertThat((String) setup.get("otpauthUri")).startsWith("otpauth://totp/fiberglass-aa:")
                .contains("secret=" + secret).contains("issuer=fiberglass-aa");
        assertThat(jdbc.queryForObject("select pending_ciphertext from user_mfa where user_id = ?", String.class,
                hr.userId())).doesNotContain(secret);

        authed(post("/api/v1/auth/mfa/setup/confirm"), restricted, Map.of("code", MfaTestCodes.wrongCode(secret)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("code"));
        authed(post("/api/v1/auth/mfa/setup/confirm"), restricted, Map.of("code", MfaTestCodes.code(secret, -1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recoveryCodes.length()").value(10));
        assertThat(audits(hr.userId(), "MFA_ENABLED")).isEqualTo(1);

        Map<?, ?> refreshed = body(refresh((String) first.get("refreshToken"), "browser-1")
                .andExpect(status().isOk()).andExpect(jsonPath("$.mfaSetupRequired").value(false)));
        mvc.perform(get("/api/v1/me").header("Authorization", TestTokens.bearer((String) refreshed.get("accessToken"))))
                .andExpect(status().isOk());

        Map<?, ?> challenge = body(login(hr, "browser-2", "WEB").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_REQUIRED"))
                .andExpect(jsonPath("$.mfaChallengeExpiresAt").exists()));
        String code = MfaTestCodes.code(secret, 0);
        Map<?, ?> signedIn = body(verify((String) challenge.get("mfaChallengeToken"), code, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(false))
                .andExpect(jsonPath("$.user.id").value(hr.userId().toString())));
        mvc.perform(get("/api/v1/me").header("Authorization", TestTokens.bearer((String) signedIn.get("accessToken"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select client_type from refresh_tokens where user_id = ? and device_id = ? "
                + "and revoked_at is null", String.class, hr.userId(), "browser-2")).isEqualTo("WEB");

        // The same code (same 30-second step) does not work a second time.
        Map<?, ?> again = body(login(hr, "browser-3", "WEB").andExpect(status().isForbidden()));
        verify((String) again.get("mfaChallengeToken"), code, null)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_INVALID"));
    }

    @Test
    void theAppSignsInWithoutASecondStepAndIsNeverRestricted() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        enrol(hr);

        login(hr, UUID.randomUUID().toString(), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(false));
        login(hr, UUID.randomUUID().toString(), "MOBILE")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(false));

        Account notEnrolled = data.account("EMPLOYEE", "HR_MANAGER");
        Map<?, ?> app = body(login(notEnrolled, UUID.randomUUID().toString(), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(false)));
        mvc.perform(get("/api/v1/me").header("Authorization", TestTokens.bearer((String) app.get("accessToken"))))
                .andExpect(status().isOk());
    }

    @Test
    void wrongCodesCountDownAndThenLockTheAccount() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String secret = enrol(hr).secret();
        String challenge = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        String wrong = MfaTestCodes.wrongCode(secret);

        verify(challenge, wrong, null).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_INVALID"))
                .andExpect(jsonPath("$.remainingAttempts").doesNotExist());
        verify(challenge, wrong, null).andExpect(jsonPath("$.remainingAttempts").value(3));
        verify(challenge, wrong, null).andExpect(jsonPath("$.remainingAttempts").value(2));
        verify(challenge, wrong, null).andExpect(jsonPath("$.remainingAttempts").value(1));
        verify(challenge, wrong, null).andExpect(status().isLocked())
                .andExpect(jsonPath("$.code").value("AUTH_ACCOUNT_LOCKED"))
                .andExpect(header().exists("Retry-After"));

        // The lock is on the account: the password alone no longer opens a sign-in, and a right code is refused.
        login(hr, "browser", "WEB").andExpect(status().isLocked());
        verify(challenge, MfaTestCodes.code(secret, 0), null).andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select locked_until is not null from users where id = ?", Boolean.class,
                hr.userId())).isTrue();
    }

    @Test
    void anUnknownChallengeOrAMissingCodeIsRefused() throws Exception {
        verify("no-such-challenge", "123456", null)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_INVALID"))
                .andExpect(jsonPath("$.remainingAttempts").value(0));

        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        enrol(hr);
        String challenge = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        verify(challenge, null, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verify(challenge, "123456", "ABCDE-FGHJK").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verify(challenge, "12x456", null).andExpect(status().isBadRequest());
    }

    @Test
    void aRecoveryCodeSignsInOnceAndIsAudited() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String recoveryCode = enrol(hr).recoveryCodes().getFirst();

        String challenge = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        verify(challenge, null, recoveryCode.toLowerCase()).andExpect(status().isOk());
        assertThat(audits(hr.userId(), "MFA_RECOVERY_CODE_USED")).isEqualTo(1);

        // A completed challenge is spent too.
        verify(challenge, null, recoveryCode).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.remainingAttempts").value(0));
        String next = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        verify(next, null, recoveryCode).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_MFA_INVALID"));

        mvc.perform(get("/api/v1/auth/mfa").header("Authorization", bearer(hr)))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.recoveryCodesRemaining").value(9));
    }

    @Test
    void newRecoveryCodesReplaceTheOldOnes() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Enrolment enrolment = enrol(hr);
        authed(post("/api/v1/auth/mfa/recovery-codes"), tokenOf(hr),
                Map.of("code", MfaTestCodes.wrongCode(enrolment.secret())))
                .andExpect(status().isBadRequest());
        List<String> fresh = recoveryCodes(hr, enrolment.secret());
        assertThat(fresh).hasSize(10).doesNotContainAnyElementsOf(enrolment.recoveryCodes());
        assertThat(audits(hr.userId(), "MFA_RECOVERY_CODES_REGENERATED")).isEqualTo(1);

        String challenge = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        verify(challenge, null, enrolment.recoveryCodes().getFirst()).andExpect(status().isUnauthorized());
        verify(challenge, null, fresh.getFirst()).andExpect(status().isOk());
    }

    @Test
    void thePolicyDecidesWhoMustSetItUp() throws Exception {
        Account supervisor = data.account("EMPLOYEE", "SUPERVISOR");
        Account employee = data.account("EMPLOYEE");
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");

        login(supervisor, "b1", "WEB").andExpect(jsonPath("$.mfaSetupRequired").value(false));
        login(hr, "b1", "WEB").andExpect(jsonPath("$.mfaSetupRequired").value(true));

        jdbc.update("update company_settings set mfa_requirement = 'ALL_DASHBOARD_USERS'");
        login(supervisor, "b2", "WEB").andExpect(jsonPath("$.mfaSetupRequired").value(true));
        login(employee, "b2", "WEB").andExpect(jsonPath("$.mfaSetupRequired").value(false));

        jdbc.update("update company_settings set mfa_requirement = 'OFF'");
        login(hr, "b3", "WEB").andExpect(jsonPath("$.mfaSetupRequired").value(false));
        mvc.perform(get("/api/v1/auth/mfa").header("Authorization", bearer(hr)))
                .andExpect(jsonPath("$.required").value(false));
    }

    @Test
    void anAccountThePolicyCoversCannotTurnItOffButOthersCan() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String hrSecret = enrol(hr).secret();
        authed(post("/api/v1/auth/mfa/disable"), tokenOf(hr), Map.of("code", MfaTestCodes.code(hrSecret, 0)))
                .andExpect(status().isForbidden());

        Account employee = data.account("EMPLOYEE");
        String secret = enrol(employee).secret();
        authed(post("/api/v1/auth/mfa/setup"), tokenOf(employee)).andExpect(status().isConflict());
        authed(post("/api/v1/auth/mfa/disable"), tokenOf(employee), Map.of("code", MfaTestCodes.wrongCode(secret)))
                .andExpect(status().isBadRequest());
        authed(post("/api/v1/auth/mfa/disable"), tokenOf(employee), Map.of("code", MfaTestCodes.code(secret, 0)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/mfa").header("Authorization", bearer(employee)))
                .andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.recoveryCodesRemaining").value(0));
        assertThat(audits(employee.userId(), "MFA_DISABLED")).isEqualTo(1);
        login(employee, "browser", "WEB").andExpect(status().isOk());
    }

    @Test
    void anAdminResetEndsOnlyTheDashboardSessions() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String secret = enrol(hr).secret();
        String app = UUID.randomUUID().toString();
        Map<?, ?> appSession = body(login(hr, app, null).andExpect(status().isOk()));
        String challenge = (String) body(login(hr, "browser", "WEB").andExpect(status().isForbidden()))
                .get("mfaChallengeToken");
        Map<?, ?> webSession = body(verify(challenge, MfaTestCodes.code(secret, 0), null).andExpect(status().isOk()));

        Account admin = data.account("EMPLOYEE", "ADMIN");
        String adminToken = tokenOf(admin);
        mvc.perform(get("/api/v1/employees/" + hr.employeeId()).header("Authorization", TestTokens.bearer(adminToken)))
                .andExpect(jsonPath("$.account.mfaEnabled").value(true));

        mvc.perform(post("/api/v1/employees/" + hr.employeeId() + "/mfa/reset"))
                .andExpect(status().isUnauthorized());
        Account employee = data.account("EMPLOYEE");
        authed(post("/api/v1/employees/" + hr.employeeId() + "/mfa/reset"), tokenOf(employee))
                .andExpect(status().isForbidden());

        authed(post("/api/v1/employees/" + hr.employeeId() + "/mfa/reset"), adminToken)
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from user_mfa where user_id = ?", Integer.class,
                hr.userId())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from mfa_recovery_codes where user_id = ?", Integer.class,
                hr.userId())).isZero();
        refresh((String) webSession.get("refreshToken"), "browser")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        refresh((String) appSession.get("refreshToken"), app).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from audit_events where action = 'MFA_RESET' "
                + "and entity_id = ?", Integer.class, hr.employeeId())).isEqualTo(1);
        mvc.perform(get("/api/v1/employees/" + hr.employeeId()).header("Authorization", TestTokens.bearer(adminToken)))
                .andExpect(jsonPath("$.account.mfaEnabled").value(false));

        authed(post("/api/v1/employees/" + hr.employeeId() + "/mfa/reset"), adminToken)
                .andExpect(status().isConflict());
        login(hr, "browser", "WEB").andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(true));
    }

    @Test
    void onlyASuperAdminResetsAnAdministrator() throws Exception {
        Account admin = data.account("EMPLOYEE", "ADMIN");
        enrol(admin);
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        authed(post("/api/v1/employees/" + admin.employeeId() + "/mfa/reset"), tokenOf(hr))
                .andExpect(status().isForbidden());
        Account superAdmin = data.account("EMPLOYEE", "SUPER_ADMIN");
        authed(post("/api/v1/employees/" + admin.employeeId() + "/mfa/reset"), tokenOf(superAdmin))
                .andExpect(status().isNoContent());
    }

    @Test
    void theOwnSettingsNeedASignedInAccount() throws Exception {
        mvc.perform(get("/api/v1/auth/mfa")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/mfa/setup")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/mfa/setup/confirm").contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"123456\"}")).andExpect(status().isUnauthorized());
    }

    private record Enrolment(String secret, List<String> recoveryCodes) {
    }

    /** Sets up and confirms an authenticator through the API (uses the code of the previous step). */
    private Enrolment enrol(Account account) throws Exception {
        String token = tokenOf(account);
        String secret = (String) body(authed(post("/api/v1/auth/mfa/setup"), token).andExpect(status().isOk()))
                .get("secret");
        Map<?, ?> confirmed = body(authed(post("/api/v1/auth/mfa/setup/confirm"), token,
                Map.of("code", MfaTestCodes.code(secret, -1))).andExpect(status().isOk()));
        @SuppressWarnings("unchecked")
        List<String> codes = (List<String>) confirmed.get("recoveryCodes");
        return new Enrolment(secret, codes);
    }

    /** Replaces the recovery codes (uses the code of the current step). */
    private List<String> recoveryCodes(Account account, String secret) throws Exception {
        Map<?, ?> result = body(authed(post("/api/v1/auth/mfa/recovery-codes"), tokenOf(account),
                Map.of("code", MfaTestCodes.code(secret, 0))).andExpect(status().isOk()));
        @SuppressWarnings("unchecked")
        List<String> codes = (List<String>) result.get("recoveryCodes");
        return codes;
    }

    private String tokenOf(Account account) {
        List<String> roles = jdbc.queryForList("select r.code from user_roles ur join roles r on r.id = ur.role_id "
                + "where ur.user_id = ?", String.class, account.userId());
        return tokens.accessToken(account.userId(), account.employeeId(), roles.toArray(String[]::new));
    }

    private String bearer(Account account) {
        return TestTokens.bearer(tokenOf(account));
    }

    private int audits(UUID userId, String action) {
        Integer count = jdbc.queryForObject("select count(*) from audit_events where action = ? and entity_id = ?",
                Integer.class, action, userId);
        return count == null ? 0 : count;
    }

    private ResultActions login(Account account, String deviceId, @Nullable String clientType) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("login", account.email());
        body.put("password", TestData.PASSWORD);
        body.put("deviceId", deviceId);
        body.put("deviceName", "Firefox on Windows");
        if (clientType != null) {
            body.put("clientType", clientType);
        }
        return mvc.perform(withIp(post("/api/v1/auth/login")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    private ResultActions verify(String challenge, @Nullable String code, @Nullable String recoveryCode)
            throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("challengeToken", challenge);
        if (code != null) {
            body.put("code", code);
        }
        if (recoveryCode != null) {
            body.put("recoveryCode", recoveryCode);
        }
        return mvc.perform(withIp(post("/api/v1/auth/mfa/verify")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    private ResultActions refresh(String refreshToken, String deviceId) throws Exception {
        return mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("refreshToken", refreshToken, "deviceId", deviceId))));
    }

    private ResultActions authed(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mvc.perform(request.header("Authorization", TestTokens.bearer(token)));
    }

    private ResultActions authed(MockHttpServletRequestBuilder request, String token, Map<String, ?> body)
            throws Exception {
        return mvc.perform(request.header("Authorization", TestTokens.bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private static MockHttpServletRequestBuilder withIp(MockHttpServletRequestBuilder request) {
        return request.with(r -> {
            r.setRemoteAddr(AuthTestClient.randomIp());
            return r;
        });
    }

    private Map<?, ?> body(ResultActions result) throws Exception {
        return json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
    }
}
