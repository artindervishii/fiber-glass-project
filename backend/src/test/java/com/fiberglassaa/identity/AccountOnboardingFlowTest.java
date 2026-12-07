package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.GreenMailConfiguration;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.icegreen.greenmail.util.GreenMail;
import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/**
 * Onboarding and password management end to end: temporary passwords (generated or the administrator's own) with
 * expiry and the forced change, activation links emailed or copied, one live credential at a time, and the emails
 * that confirm a password change. Against the real database and an in-process SMTP server.
 */
@IntegrationTest
class AccountOnboardingFlowTest {

    private static final Pattern INVITATION_LINK = Pattern.compile(
            "https://admin\\.fiberglass-aa\\.test/accept-invitation#token=([A-Za-z0-9_-]{43})");
    private static final Pattern RESET_LINK = Pattern.compile(
            "https://admin\\.fiberglass-aa\\.test/reset-password#token=([A-Za-z0-9_-]{43})");
    private static final String OWN_PASSWORD = "tram-depot-at-dawn-7";

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    AuthTestClient auth;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    GreenMail greenMail;

    @Autowired
    PasswordTokenService passwordTokens;

    @Test
    void aGeneratedTemporaryPasswordMustBeChangedBeforeAnythingElse() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String number = TestData.unique("TMP");
        String email = number.toLowerCase() + "@example.test";
        Instant before = Instant.now();
        Map<?, ?> created = body(authed(post("/api/v1/employees"), token(hr),
                newEmployee(number, email, "ONE_TIME_PASSWORD", null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.oneTimePassword").isString())
                .andExpect(jsonPath("$.invitation").doesNotExist())
                .andExpect(jsonPath("$.employee.account.setupState").value("TEMPORARY_PASSWORD"))
                .andExpect(jsonPath("$.employee.account.mustChangePassword").value(true)));
        String oneTimePassword = (String) created.get("oneTimePassword");
        Instant expiresAt = Instant.parse((String) created.get("temporaryPasswordExpiresAt"));
        int hours = jdbc.queryForObject("select temporary_password_hours from company_settings", Integer.class);
        assertThat(expiresAt).isBetween(before.plus(Duration.ofHours(hours)).minusSeconds(5),
                Instant.now().plus(Duration.ofHours(hours)).plusSeconds(5));
        String employeeId = (String) ((Map<?, ?>) created.get("employee")).get("id");
        assertThat(auditDetail(UUID.fromString(employeeId), "EMPLOYEE_CREATED", "temporaryPassword"))
                .isEqualTo("GENERATED");

        AuthTestClient.Tokens session = auth.login(number, oneTimePassword);
        assertThat(session.mustChangePassword()).isTrue();
        mvc.perform(get("/api/v1/me").header("Authorization", session.bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_PASSWORD_CHANGE_REQUIRED"));
        mvc.perform(post("/api/v1/auth/mfa/setup").header("Authorization", session.bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_PASSWORD_CHANGE_REQUIRED"));

        changePassword(session, oneTimePassword, oneTimePassword)
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        changePassword(session, oneTimePassword, "Passwort2026!")
                .andExpect(jsonPath("$.fieldErrors[0].field").value("newPassword"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
        changePassword(session, oneTimePassword, number + "-lantern")
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID"));
        changePassword(session, oneTimePassword, OWN_PASSWORD).andExpect(status().isNoContent());

        AuthTestClient.Tokens refreshed = auth.refresh(session);
        assertThat(refreshed.mustChangePassword()).isFalse();
        mvc.perform(get("/api/v1/me").header("Authorization", refreshed.bearer())).andExpect(status().isOk());
        authed(get("/api/v1/employees/" + employeeId), token(hr))
                .andExpect(jsonPath("$.account.setupState").value("ACTIVE"))
                .andExpect(jsonPath("$.account.temporaryPasswordExpiresAt").doesNotExist());

        MimeMessage confirmation = awaitMails(email, 1).getFirst();
        assertThat(confirmation.getSubject()).isEqualTo("Fjalëkalimi yt u ndryshua");
        String text = GreenMailConfiguration.part(confirmation, "text/plain");
        assertThat(text).contains("Ana").doesNotContain(OWN_PASSWORD).doesNotContain(oneTimePassword)
                .contains("https://admin.fiberglass-aa.test/forgot-password");
        assertThat(audits(UUID.fromString(userIdOf(employeeId)), "PASSWORD_CHANGED")).isEqualTo(1);
    }

    @Test
    void anAdministratorsOwnTemporaryPasswordFollowsTheRulesAndIsNeverReturned() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String number = TestData.unique("MAN");
        authed(post("/api/v1/employees"), token(hr),
                newEmployee(number, number.toLowerCase() + "@example.test", "INVITATION", OWN_PASSWORD))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("temporaryPassword"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        expectPasswordError(hr, number, "Passwort2026!", "INVALID");
        expectPasswordError(hr, number, "short", "TOO_SHORT");
        // 40 characters but 120 bytes: BCrypt would fail on it (it used to be a 500).
        expectPasswordError(hr, number, "€".repeat(40), "TOO_LONG");
        expectPasswordError(hr, number, "x".repeat(65), "TOO_LONG");

        Map<?, ?> created = body(authed(post("/api/v1/employees"), token(hr),
                newEmployee(number, null, "ONE_TIME_PASSWORD", OWN_PASSWORD))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.oneTimePassword").doesNotExist())
                .andExpect(jsonPath("$.temporaryPasswordExpiresAt").isString()));
        String employeeId = (String) ((Map<?, ?>) created.get("employee")).get("id");
        assertThat(auditDetail(UUID.fromString(employeeId), "EMPLOYEE_CREATED", "temporaryPassword"))
                .isEqualTo("MANUAL");
        assertThat(auth.login(number, OWN_PASSWORD).mustChangePassword()).isTrue();

        String another = "harbour-crane-at-noon-3";
        authed(post("/api/v1/employees/" + employeeId + "/reset-password"), token(hr),
                Map.of("temporaryPassword", another))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.oneTimePassword").doesNotExist())
                .andExpect(jsonPath("$.expiresAt").isString());
        auth.loginRaw(number, OWN_PASSWORD, "d", AuthTestClient.randomIp()).andExpect(status().isUnauthorized());
        assertThat(auth.login(number, another).mustChangePassword()).isTrue();
        assertThat(auditDetail(UUID.fromString(employeeId), "PASSWORD_RESET", "temporaryPassword"))
                .isEqualTo("MANUAL");
    }

    @Test
    void anExpiredTemporaryPasswordIsRefusedOnlyAfterTheRightPassword() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account account = data.account("EMPLOYEE");
        data.temporaryPassword(account.userId(), Duration.ofDays(1));
        AuthTestClient.Tokens session = auth.login(account.employeeNumber(), TestData.PASSWORD);
        assertThat(session.mustChangePassword()).isTrue();

        data.temporaryPassword(account.userId(), Duration.ofMinutes(-1));
        auth.loginRaw(account.employeeNumber(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_TEMPORARY_PASSWORD_EXPIRED"));
        auth.loginRaw(account.employeeNumber(), "not-the-password", "d", AuthTestClient.randomIp())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_INVALID_CREDENTIALS"));
        // The right password is not a failure: only the wrong one counts.
        assertThat(jdbc.queryForObject("select failed_login_attempts from users where id = ?", Integer.class,
                account.userId())).isEqualTo(1);

        auth.refreshRaw(session.refreshToken(), session.deviceId())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        changePassword(session, TestData.PASSWORD, OWN_PASSWORD)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_TEMPORARY_PASSWORD_EXPIRED"));

        authed(get("/api/v1/employees/" + account.employeeId()), token(hr))
                .andExpect(jsonPath("$.account.setupState").value("TEMPORARY_PASSWORD_EXPIRED"))
                .andExpect(jsonPath("$.account.temporaryPasswordExpiresAt").isString());
        authed(get("/api/v1/employees").param("search", account.employeeNumber()), token(hr))
                .andExpect(jsonPath("$.items[0].setupState").value("TEMPORARY_PASSWORD_EXPIRED"));

        Map<?, ?> reset = body(authed(post("/api/v1/employees/" + account.employeeId() + "/reset-password"),
                token(hr)).andExpect(status().isOk()));
        assertThat(auth.login(account.employeeNumber(), (String) reset.get("oneTimePassword")).mustChangePassword())
                .isTrue();
        authed(get("/api/v1/employees/" + account.employeeId()), token(hr))
                .andExpect(jsonPath("$.account.setupState").value("TEMPORARY_PASSWORD"));
    }

    @Test
    void aCopiedActivationLinkReplacesTheTemporaryPasswordAndTheEmailedLink() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account account = data.account("EMPLOYEE");
        data.temporaryPassword(account.userId(), Duration.ofDays(3));
        String path = "/api/v1/employees/" + account.employeeId() + "/invitation";

        authed(post(path), token(hr)).andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryStatus").value("PENDING"))
                .andExpect(jsonPath("$.activationUrl").doesNotExist());
        String emailed = linkToken(INVITATION_LINK, awaitMails(account.email(), 1).getFirst());
        auth.loginRaw(account.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isUnauthorized());

        Map<?, ?> copied = body(authed(post(path), token(hr), Map.of("delivery", "LINK"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.deliveryStatus").value("MANUAL"))
                .andExpect(jsonPath("$.sentTo").doesNotExist()));
        String copiedToken = linkToken(INVITATION_LINK, (String) copied.get("activationUrl"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", emailed))
                .andExpect(jsonPath("$.code").value("AUTH_RESET_TOKEN_INVALID"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", copiedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purpose").value("INVITATION"))
                .andExpect(jsonPath("$.employeeNumber").value(account.employeeNumber()))
                .andExpect(jsonPath("$.passwordMaxLength").value(64))
                .andExpect(jsonPath("$.companyName").isString())
                .andExpect(jsonPath("$.dashboardAccess").value(false));
        authed(get("/api/v1/employees/" + account.employeeId()), token(hr))
                .andExpect(jsonPath("$.account.setupState").value("INVITATION_PENDING"))
                .andExpect(jsonPath("$.account.invitation.deliveryStatus").value("MANUAL"))
                .andExpect(jsonPath("$.account.invitation.activationUrl").doesNotExist());
        assertThat(audits(account.employeeId(), "INVITATION_SENT")).isEqualTo(1);
        assertThat(audits(account.employeeId(), "INVITATION_LINK_CREATED")).isEqualTo(1);

        postJson("/api/v1/auth/password/reset", Map.of("token", copiedToken, "newPassword", OWN_PASSWORD))
                .andExpect(status().isNoContent());
        assertThat(auth.login(account.email(), OWN_PASSWORD).mustChangePassword()).isFalse();
        authed(post(path), token(hr), Map.of("delivery", "LINK")).andExpect(status().isConflict());
        Thread.sleep(300);
        // Copying sends nothing, and accepting an invitation is not a "password changed" event.
        assertThat(mailsTo(account.email())).hasSize(1);
    }

    @Test
    void activationLinksAreCappedPerHour() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account account = data.account("EMPLOYEE");
        data.temporaryPassword(account.userId(), Duration.ofDays(3));
        String path = "/api/v1/employees/" + account.employeeId() + "/invitation";
        for (int i = 0; i < 5; i++) {
            authed(post(path), token(hr), Map.of("delivery", "LINK")).andExpect(status().isOk());
        }
        authed(post(path), token(hr), Map.of("delivery", "LINK"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void aNewEmailAddressStopsTheLinksSentToTheOldOne() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String number = TestData.unique("MOV");
        String oldAddress = number.toLowerCase() + "@example.test";
        Map<?, ?> created = body(authed(post("/api/v1/employees"), token(hr),
                newEmployee(number, oldAddress, "INVITATION", null)).andExpect(status().isCreated()));
        Map<?, ?> employee = (Map<?, ?>) created.get("employee");
        String employeeId = (String) employee.get("id");
        String token = linkToken(INVITATION_LINK, awaitMails(oldAddress, 1).getFirst());

        String newAddress = "new-" + oldAddress;
        Map<String, Object> update = new LinkedHashMap<>();
        update.put("firstName", "Ana");
        update.put("lastName", "Invited");
        update.put("email", newAddress);
        update.put("timeZone", employee.get("timeZone"));
        update.put("holidayRegion", employee.get("holidayRegion"));
        update.put("workScheduleId", ((Map<?, ?>) employee.get("workSchedule")).get("id"));
        update.put("version", employee.get("version"));
        authed(put("/api/v1/employees/" + employeeId), token(hr), update).andExpect(status().isOk())
                .andExpect(jsonPath("$.account.setupState").value("INVITATION_EXPIRED"))
                .andExpect(jsonPath("$.account.invitation.status").value("REVOKED"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", token))
                .andExpect(jsonPath("$.code").value("AUTH_RESET_TOKEN_INVALID"));

        authed(post("/api/v1/employees/" + employeeId + "/invitation"), token(hr))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sentTo").value(newAddress));
        assertThat(linkToken(INVITATION_LINK, awaitMails(newAddress, 1).getFirst())).isNotEqualTo(token);
    }

    @Test
    void theEmployeeLearnsOfAnAdministratorsResetButNotThePassword() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account account = data.account("EMPLOYEE");
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'de')", account.userId());
        String path = "/api/v1/employees/" + account.employeeId() + "/reset-password";

        Map<?, ?> first = body(authed(post(path), token(hr)).andExpect(status().isOk()));
        String oneTimePassword = (String) first.get("oneTimePassword");
        MimeMessage mail = awaitMails(account.email(), 1).getFirst();
        assertThat(mail.getSubject()).isEqualTo("Dein Passwort wurde geändert");
        String text = GreenMailConfiguration.part(mail, "text/plain");
        String html = GreenMailConfiguration.part(mail, "text/html");
        assertThat(text).contains("Administration").doesNotContain(oneTimePassword).doesNotContain("forgot-password");
        assertThat(html).doesNotContain(oneTimePassword);

        // The employee never chose the temporary password, so a second reset tells them nothing new.
        authed(post(path), token(hr)).andExpect(status().isOk());
        Thread.sleep(300);
        assertThat(mailsTo(account.email())).hasSize(1);
    }

    @Test
    void aResetThroughTheLinkIsConfirmedByEmail() throws Exception {
        Account account = data.account("EMPLOYEE");
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'en')", account.userId());
        postJson("/api/v1/auth/password/forgot", Map.of("login", account.email())).andExpect(status().isAccepted());
        String token = linkToken(RESET_LINK, awaitMails(account.email(), 1).getFirst());
        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", OWN_PASSWORD))
                .andExpect(status().isNoContent());

        MimeMessage confirmation = awaitMails(account.email(), 2).get(1);
        assertThat(confirmation.getSubject()).isEqualTo("Your password was changed");
        assertThat(GreenMailConfiguration.part(confirmation, "text/plain"))
                .contains("reset link").contains("https://admin.fiberglass-aa.test/forgot-password")
                .doesNotContain(OWN_PASSWORD);
    }

    @Test
    void thePasswordPolicyIsPublic() throws Exception {
        int minLength = jdbc.queryForObject("select password_min_length from company_settings", Integer.class);
        mvc.perform(get("/api/v1/auth/password/policy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minLength").value(minLength))
                .andExpect(jsonPath("$.maxLength").value(64))
                .andExpect(jsonPath("$.resetLinkValidMinutes").value(60));
    }

    @Test
    void theEmailedLinkEndpointsHaveAClientBudgetOfTheirOwn() throws Exception {
        String ip = AuthTestClient.randomIp();
        for (int i = 0; i < 10; i++) {
            postJson("/api/v1/auth/password/forgot", Map.of("login", "nobody-" + i + "@example.test"), ip)
                    .andExpect(status().isAccepted());
        }
        postJson("/api/v1/auth/password/forgot", Map.of("login", "nobody@example.test"), ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(header().exists("Retry-After"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", "x".repeat(43)), ip)
                .andExpect(status().isTooManyRequests());
        // Logins from the same address keep their own budget.
        Account account = data.account("EMPLOYEE");
        auth.loginRaw(account.email(), TestData.PASSWORD, "d", ip).andExpect(status().isOk());
    }

    @Test
    void onlyAccountManagersHandOutCredentials() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account employee = data.account("EMPLOYEE");
        Account admin = data.account("EMPLOYEE", "ADMIN");
        Account fresh = data.account("EMPLOYEE");
        data.temporaryPassword(fresh.userId(), Duration.ofDays(3));
        String invitation = "/api/v1/employees/" + fresh.employeeId() + "/invitation";
        String reset = "/api/v1/employees/" + fresh.employeeId() + "/reset-password";

        mvc.perform(post(invitation).contentType(MediaType.APPLICATION_JSON).content("{\"delivery\":\"LINK\"}"))
                .andExpect(status().isUnauthorized());
        authed(post(invitation), token(employee), Map.of("delivery", "LINK")).andExpect(status().isForbidden());
        authed(post(reset), token(employee), Map.of("temporaryPassword", OWN_PASSWORD))
                .andExpect(status().isForbidden());
        authed(post("/api/v1/employees/" + admin.employeeId() + "/reset-password"), token(hr),
                Map.of("temporaryPassword", OWN_PASSWORD)).andExpect(status().isForbidden());
        authed(get("/api/v1/employees/" + fresh.employeeId()), token(employee)).andExpect(status().isForbidden());

        authed(post(invitation), token(hr), Map.of("delivery", "SMS")).andExpect(status().isBadRequest());
        // An account whose holder chose their own password gets a temporary password instead.
        authed(post("/api/v1/employees/" + employee.employeeId() + "/invitation"), token(hr))
                .andExpect(status().isConflict());
    }

    @Test
    void emailsStillUnsentLongAfterTheirLinkWasMadeCountAsFailed() {
        Account account = data.account("EMPLOYEE");
        UUID stale = pendingLink(account, "20 minutes");
        UUID recent = pendingLink(account, "1 minute");
        passwordTokens.failStaleDeliveries();
        assertThat(deliveryStatus(stale)).isEqualTo("FAILED");
        assertThat(deliveryStatus(recent)).isEqualTo("PENDING");
    }

    private UUID pendingLink(Account account, String age) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into password_tokens (id, user_id, purpose, token_hash, sent_to, language, created_at,
                                             expires_at, delivery_status)
                values (?, ?, 'INVITATION', ?, ?, 'en', now() - cast(? as interval), now() + interval '1 day',
                        'PENDING')""", id, account.userId(), UUID.randomUUID().toString().replace("-", ""),
                account.email(), age);
        return id;
    }

    private String deliveryStatus(UUID linkId) {
        return jdbc.queryForObject("select delivery_status from password_tokens where id = ?", String.class, linkId);
    }

    private void expectPasswordError(Account hr, String number, String password, String code) throws Exception {
        authed(post("/api/v1/employees"), token(hr), newEmployee(number, null, "ONE_TIME_PASSWORD", password))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("temporaryPassword"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value(code));
    }

    private ResultActions changePassword(AuthTestClient.Tokens session, String current, String next)
            throws Exception {
        return mvc.perform(post("/api/v1/auth/password").header("Authorization", session.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPassword", current, "newPassword", next))));
    }

    private Map<String, Object> newEmployee(String number, @Nullable String email, String onboarding,
                                            @Nullable String temporaryPassword) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("employeeNumber", number);
        request.put("firstName", "Ana");
        request.put("lastName", "Invited");
        if (email != null) {
            request.put("email", email);
        }
        request.put("language", "sq");
        request.put("onboarding", onboarding);
        if (temporaryPassword != null) {
            request.put("temporaryPassword", temporaryPassword);
        }
        return request;
    }

    private String userIdOf(String employeeId) {
        return jdbc.queryForObject("select user_id::text from employees where id = ?::uuid", String.class, employeeId);
    }

    private static String linkToken(Pattern link, MimeMessage mail) throws Exception {
        return linkToken(link, GreenMailConfiguration.part(mail, "text/plain"));
    }

    private static String linkToken(Pattern link, @Nullable String text) {
        assertThat(text).isNotNull();
        Matcher matcher = link.matcher(text);
        assertThat(matcher.find()).as("link in %s", text).isTrue();
        return matcher.group(1);
    }

    private List<MimeMessage> awaitMails(String recipient, int count) throws Exception {
        long deadline = System.currentTimeMillis() + 10_000;
        List<MimeMessage> found = mailsTo(recipient);
        while (found.size() < count && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
            found = mailsTo(recipient);
        }
        assertThat(found).hasSizeGreaterThanOrEqualTo(count);
        return found;
    }

    private List<MimeMessage> mailsTo(String recipient) {
        return Arrays.stream(greenMail.getReceivedMessages()).filter(message -> {
            try {
                return Arrays.stream(message.getRecipients(Message.RecipientType.TO))
                        .anyMatch(address -> address.toString().equalsIgnoreCase(recipient));
            } catch (MessagingException ex) {
                throw new IllegalStateException(ex);
            }
        }).toList();
    }

    private int audits(UUID entityId, String action) {
        Integer count = jdbc.queryForObject("select count(*) from audit_events where action = ? and entity_id = ?",
                Integer.class, action, entityId);
        return count == null ? 0 : count;
    }

    private @Nullable String auditDetail(UUID entityId, String action, String key) {
        return jdbc.queryForObject("select details ->> ? from audit_events where action = ? and entity_id = ? "
                + "order by occurred_at desc limit 1", String.class, key, action, entityId);
    }

    private String token(Account account) {
        List<String> roles = jdbc.queryForList("select r.code from user_roles ur join roles r on r.id = ur.role_id "
                + "where ur.user_id = ?", String.class, account.userId());
        return tokens.accessToken(account.userId(), account.employeeId(), roles.toArray(String[]::new));
    }

    private ResultActions postJson(String path, Map<String, ?> body) throws Exception {
        return postJson(path, body, AuthTestClient.randomIp());
    }

    private ResultActions postJson(String path, Map<String, ?> body, String clientIp) throws Exception {
        return mvc.perform(post(path)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))
                .with(request -> {
                    request.setRemoteAddr(clientIp);
                    return request;
                }));
    }

    private ResultActions authed(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mvc.perform(request.header("Authorization", TestTokens.bearer(token)));
    }

    private ResultActions authed(MockHttpServletRequestBuilder request, String token, Map<String, ?> body)
            throws Exception {
        return mvc.perform(request.header("Authorization", TestTokens.bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private Map<?, ?> body(ResultActions result) throws Exception {
        return json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
    }
}
