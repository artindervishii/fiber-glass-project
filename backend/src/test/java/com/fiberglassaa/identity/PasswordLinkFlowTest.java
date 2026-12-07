package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

/** Forgot password, emailed reset links and employee invitations, against an in-process SMTP server. */
@IntegrationTest
class PasswordLinkFlowTest {

    private static final Pattern RESET_LINK = Pattern.compile(
            "https://admin\\.fiberglass-aa\\.test/reset-password#token=([A-Za-z0-9_-]{43})");
    private static final Pattern INVITATION_LINK = Pattern.compile(
            "https://admin\\.fiberglass-aa\\.test/accept-invitation#token=([A-Za-z0-9_-]{43})");
    private static final String NEW_PASSWORD = "a-much-better-secret-7";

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

    @Test
    void aResetLinkSetsANewPasswordAndEndsEverySession() throws Exception {
        Account account = data.account("EMPLOYEE");
        AuthTestClient.Tokens session = auth.login(account.email(), TestData.PASSWORD);

        forgot(account.email().toUpperCase(), "en").andExpect(status().isAccepted());
        MimeMessage mail = awaitMails(account.email(), 1).getFirst();
        assertThat(mail.getSubject()).isEqualTo("Reset your password");
        assertThat(mail.getFrom()[0].toString()).isEqualTo("no-reply@fiberglass-aa.test");
        String text = GreenMailConfiguration.part(mail, "text/plain");
        String html = GreenMailConfiguration.part(mail, "text/html");
        // The email greets by first name and never names the account's other details in the subject.
        assertThat(text).contains("Hello Test,").contains("60 minutes");
        assertThat(html).contains("href=\"https://admin.fiberglass-aa.test/reset-password#token=");
        String token = token(RESET_LINK, text);
        assertThat(jdbc.queryForObject("select count(*) from password_tokens where token_hash like ?", Integer.class,
                "%" + token + "%")).isZero();
        awaitDelivery(account.userId(), "SENT");

        postJson("/api/v1/auth/password/token-info", Map.of("token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.purpose").value("PASSWORD_RESET"))
                .andExpect(jsonPath("$.login").value(account.email()))
                .andExpect(jsonPath("$.displayName").value("Test " + account.employeeNumber()));

        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", "short"))
                .andExpect(status().isBadRequest());
        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", NEW_PASSWORD))
                .andExpect(status().isNoContent());

        auth.refreshRaw(session.refreshToken(), session.deviceId()).andExpect(status().isUnauthorized());
        auth.loginRaw(account.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isUnauthorized());
        assertThat(auth.login(account.email(), NEW_PASSWORD).mustChangePassword()).isFalse();

        postJson("/api/v1/auth/password/token-info", Map.of("token", token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("AUTH_RESET_TOKEN_INVALID"));
        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", NEW_PASSWORD + "x"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("AUTH_RESET_TOKEN_INVALID"));
        assertThat(audits(account.userId(), "PASSWORD_RESET_REQUESTED")).isEqualTo(1);
        assertThat(audits(account.userId(), "PASSWORD_RESET_COMPLETED")).isEqualTo(1);
    }

    @Test
    void aResetAlsoLiftsALockAndAForcedChange() throws Exception {
        Account account = data.account("EMPLOYEE");
        jdbc.update("update users set must_change_password = true, password_state = 'TEMPORARY', "
                + "temporary_password_expires_at = now() + interval '1 day', "
                + "locked_until = now() + interval '10 minutes' where id = ?", account.userId());
        forgot(account.employeeNumber(), null).andExpect(status().isAccepted());
        String token = token(RESET_LINK, GreenMailConfiguration.part(awaitMails(account.email(), 1).getFirst(),
                "text/plain"));
        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", NEW_PASSWORD))
                .andExpect(status().isNoContent());
        assertThat(auth.login(account.employeeNumber(), NEW_PASSWORD).mustChangePassword()).isFalse();
    }

    @Test
    void forgotPasswordAnswersAlikeAndSendsNothingWithoutAnActiveAccountAndAddress() throws Exception {
        forgot("nobody-" + UUID.randomUUID() + "@example.test", "en").andExpect(status().isAccepted());
        forgot("NO-SUCH-NUMBER", null).andExpect(status().isAccepted());

        Account disabled = data.account(false, "EMPLOYEE");
        forgot(disabled.email(), null).andExpect(status().isAccepted());

        Account withoutEmail = data.account("EMPLOYEE");
        String address = withoutEmail.email();
        jdbc.update("update users set email = null where id = ?", withoutEmail.userId());
        jdbc.update("update employees set email = null where id = ?", withoutEmail.employeeId());
        forgot(withoutEmail.employeeNumber(), null).andExpect(status().isAccepted());

        Thread.sleep(500);
        assertThat(mailsTo(disabled.email())).isEmpty();
        assertThat(mailsTo(address)).isEmpty();
        assertThat(jdbc.queryForObject("select count(*) from password_tokens where user_id in (?, ?)", Integer.class,
                disabled.userId(), withoutEmail.userId())).isZero();
    }

    @Test
    void onlyTheNewestLinkWorksAndRequestsAreCappedPerHour() throws Exception {
        Account account = data.account("EMPLOYEE");
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'de')", account.userId());
        forgot(account.email(), "en").andExpect(status().isAccepted());
        forgot(account.email(), "en").andExpect(status().isAccepted());
        List<MimeMessage> mails = awaitMails(account.email(), 2);
        // The account's own language wins over the page's.
        assertThat(mails.getFirst().getSubject()).isEqualTo("Passwort zurücksetzen");
        assertThat(GreenMailConfiguration.part(mails.getFirst(), "text/plain")).contains("Hallo Test");

        List<String> issued = mails.stream().map(this::resetToken).toList();
        postJson("/api/v1/auth/password/token-info", Map.of("token", issued.get(0))).andExpect(status().isBadRequest());
        postJson("/api/v1/auth/password/token-info", Map.of("token", issued.get(1))).andExpect(status().isOk());

        forgot(account.email(), null).andExpect(status().isAccepted());
        forgot(account.email(), null).andExpect(status().isAccepted());
        awaitMails(account.email(), 3);
        Thread.sleep(500);
        assertThat(mailsTo(account.email())).hasSize(3);
    }

    @Test
    void anInvitedEmployeeChoosesTheirOwnPassword() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String number = TestData.unique("INV");
        String email = number.toLowerCase() + "@example.test";

        Map<?, ?> created = body(authed(post("/api/v1/employees"), token(hr), newEmployee(number, email, "INVITATION"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.oneTimePassword").doesNotExist())
                .andExpect(jsonPath("$.invitation.status").value("PENDING"))
                .andExpect(jsonPath("$.invitation.sentTo").value(email))
                .andExpect(jsonPath("$.invitation.acceptedAt").doesNotExist()));
        String employeeId = (String) ((Map<?, ?>) created.get("employee")).get("id");

        MimeMessage mail = awaitMails(email, 1).getFirst();
        assertThat(mail.getSubject()).startsWith("Konfiguro llogarinë tënde te ");
        String text = GreenMailConfiguration.part(mail, "text/plain");
        assertThat(text).contains("Mirë se erdhe, Ana").contains(email).contains(number);
        String token = token(INVITATION_LINK, text);
        awaitDelivery(UUID.fromString(userIdOf(employeeId)), "SENT");
        authed(get("/api/v1/employees/" + employeeId), token(hr))
                .andExpect(jsonPath("$.account.invitation.status").value("PENDING"))
                .andExpect(jsonPath("$.account.invitation.delivered").value(true));

        auth.loginRaw(email, "anything-at-all", "d", AuthTestClient.randomIp()).andExpect(status().isUnauthorized());
        postJson("/api/v1/auth/password/token-info", Map.of("token", token))
                .andExpect(jsonPath("$.purpose").value("INVITATION"))
                .andExpect(jsonPath("$.login").value(email));
        postJson("/api/v1/auth/password/reset", Map.of("token", token, "newPassword", NEW_PASSWORD))
                .andExpect(status().isNoContent());
        assertThat(auth.login(email, NEW_PASSWORD).mustChangePassword()).isFalse();

        authed(get("/api/v1/employees/" + employeeId), token(hr))
                .andExpect(jsonPath("$.account.invitation.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.account.invitation.acceptedAt").exists());
        authed(post("/api/v1/employees/" + employeeId + "/invitation"), token(hr)).andExpect(status().isConflict());
        assertThat(audits(UUID.fromString(userIdOf(employeeId)), "INVITATION_ACCEPTED")).isEqualTo(1);
    }

    @Test
    void anInvitationNeedsAnEmailAddress() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Map<String, Object> request = newEmployee(TestData.unique("INV"), null, "INVITATION");
        authed(post("/api/v1/employees"), token(hr), request)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
    }

    @Test
    void anInvitationCanBeResentAndRevokedUntilTheEmployeeChoosesAPassword() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account fresh = data.account("EMPLOYEE");
        data.temporaryPassword(fresh.userId(), Duration.ofDays(3));
        String path = "/api/v1/employees/" + fresh.employeeId() + "/invitation";

        mvc.perform(post(path)).andExpect(status().isUnauthorized());
        authed(post(path), token(data.account("EMPLOYEE"))).andExpect(status().isForbidden());

        authed(post(path), token(hr)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PENDING"));
        authed(post(path), token(hr)).andExpect(status().isOk());
        List<MimeMessage> mails = awaitMails(fresh.email(), 2);
        String first = token(INVITATION_LINK, GreenMailConfiguration.part(mails.get(0), "text/plain"));
        String second = token(INVITATION_LINK, GreenMailConfiguration.part(mails.get(1), "text/plain"));
        postJson("/api/v1/auth/password/token-info", Map.of("token", first)).andExpect(status().isBadRequest());
        postJson("/api/v1/auth/password/token-info", Map.of("token", second)).andExpect(status().isOk());

        authed(delete(path), token(hr)).andExpect(status().isNoContent());
        postJson("/api/v1/auth/password/token-info", Map.of("token", second)).andExpect(status().isBadRequest());
        authed(delete(path), token(hr)).andExpect(status().isNotFound());
        authed(get("/api/v1/employees/" + fresh.employeeId()), token(hr))
                .andExpect(jsonPath("$.account.invitation.status").value("REVOKED"));
        assertThat(audits(fresh.employeeId(), "INVITATION_SENT")).isEqualTo(2);
        assertThat(audits(fresh.employeeId(), "INVITATION_REVOKED")).isEqualTo(1);

        // The invitation ended the temporary password: one credential at a time.
        auth.loginRaw(fresh.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isUnauthorized());
        authed(post(path), token(hr)).andExpect(status().isOk());
        String third = token(INVITATION_LINK, GreenMailConfiguration.part(awaitMails(fresh.email(), 3).get(2),
                "text/plain"));
        postJson("/api/v1/auth/password/reset", Map.of("token", third, "newPassword", NEW_PASSWORD))
                .andExpect(status().isNoContent());
        authed(post(path), token(hr)).andExpect(status().isConflict());
    }

    @Test
    void onlyASuperAdminInvitesAnAdministratorAndDeactivationStopsOpenLinks() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        Account admin = data.account("EMPLOYEE", "ADMIN");
        authed(post("/api/v1/employees/" + admin.employeeId() + "/invitation"), token(hr))
                .andExpect(status().isForbidden());

        Account fresh = data.account("EMPLOYEE");
        data.temporaryPassword(fresh.userId(), Duration.ofDays(3));
        authed(post("/api/v1/employees/" + fresh.employeeId() + "/invitation"), token(hr)).andExpect(status().isOk());
        String link = token(INVITATION_LINK, GreenMailConfiguration.part(awaitMails(fresh.email(), 1).getFirst(),
                "text/plain"));
        authed(post("/api/v1/employees/" + fresh.employeeId() + "/deactivate"), token(hr))
                .andExpect(status().is2xxSuccessful());
        postJson("/api/v1/auth/password/reset", Map.of("token", link, "newPassword", NEW_PASSWORD))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("AUTH_RESET_TOKEN_INVALID"));
    }

    private Map<String, Object> newEmployee(String number, @Nullable String email, String onboarding) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("employeeNumber", number);
        request.put("firstName", "Ana");
        request.put("lastName", "Invited");
        if (email != null) {
            request.put("email", email);
        }
        request.put("language", "sq");
        request.put("onboarding", onboarding);
        return request;
    }

    private String userIdOf(String employeeId) {
        return jdbc.queryForObject("select user_id::text from employees where id = ?::uuid", String.class, employeeId);
    }

    private String resetToken(MimeMessage mail) {
        try {
            return token(RESET_LINK, GreenMailConfiguration.part(mail, "text/plain"));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String token(Pattern link, @Nullable String text) {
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

    private void awaitDelivery(UUID userId, String status) throws Exception {
        long deadline = System.currentTimeMillis() + 10_000;
        while (System.currentTimeMillis() < deadline) {
            List<String> statuses = jdbc.queryForList("select delivery_status from password_tokens where user_id = ? "
                    + "order by created_at desc limit 1", String.class, userId);
            if (statuses.equals(List.of(status))) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("delivery status never became " + status);
    }

    private int audits(UUID entityId, String action) {
        Integer count = jdbc.queryForObject("select count(*) from audit_events where action = ? and entity_id = ?",
                Integer.class, action, entityId);
        return count == null ? 0 : count;
    }

    private String token(Account account) {
        List<String> roles = jdbc.queryForList("select r.code from user_roles ur join roles r on r.id = ur.role_id "
                + "where ur.user_id = ?", String.class, account.userId());
        return tokens.accessToken(account.userId(), account.employeeId(), roles.toArray(String[]::new));
    }

    private ResultActions forgot(String login, @Nullable String language) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("login", login);
        if (language != null) {
            body.put("language", language);
        }
        return postJson("/api/v1/auth/password/forgot", body);
    }

    private ResultActions postJson(String path, Map<String, ?> body) throws Exception {
        return mvc.perform(post(path)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))
                .with(request -> {
                    request.setRemoteAddr(AuthTestClient.randomIp());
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
