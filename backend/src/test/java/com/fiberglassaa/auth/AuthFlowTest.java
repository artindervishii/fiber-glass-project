package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.AuthTestClient.Tokens;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.common.events.DeviceSignedOut;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@IntegrationTest
@RecordApplicationEvents
class AuthFlowTest {

    @Autowired
    ApplicationEvents events;

    @Autowired
    MockMvc mvc;

    @Autowired
    AuthTestClient auth;

    @Autowired
    TestData data;

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void logsInWithEmployeeNumberOrEmailInAnyCase() throws Exception {
        Account account = data.account("EMPLOYEE");

        Tokens byNumber = auth.login(account.employeeNumber().toLowerCase(), TestData.PASSWORD);
        Tokens byEmail = auth.login(account.email().toUpperCase(), TestData.PASSWORD);

        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, byNumber.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.employeeNumber").value(account.employeeNumber()));
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, byEmail.bearer())).andExpect(status().isOk());
        assertThat(byNumber.mustChangePassword()).isFalse();
    }

    @Test
    void loginResponseFollowsTheAuthContract() throws Exception {
        Account account = data.account("EMPLOYEE");

        auth.loginRaw(account.employeeNumber(), TestData.PASSWORD, "device-1", AuthTestClient.randomIp())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString())
                .andExpect(jsonPath("$.accessTokenExpiresAt").isString())
                .andExpect(jsonPath("$.refreshToken").isString())
                .andExpect(jsonPath("$.refreshTokenExpiresAt").isString())
                .andExpect(jsonPath("$.mustChangePassword").value(false))
                .andExpect(jsonPath("$.user.id").value(account.userId().toString()))
                .andExpect(jsonPath("$.user.employeeId").value(account.employeeId().toString()))
                .andExpect(jsonPath("$.user.displayName").value("Test " + account.employeeNumber()))
                .andExpect(jsonPath("$.user.language").value("de"));
    }

    @Test
    void wrongPasswordCountsDownThenLocksAndUnknownLoginsLookTheSame() throws Exception {
        Account account = data.account("EMPLOYEE");
        List<String> known = failFiveTimes(account.employeeNumber());
        List<String> unknown = failFiveTimes("FG-NOBODY-" + UUID.randomUUID().toString().substring(0, 8));

        assertThat(known).containsExactly("AUTH_INVALID_CREDENTIALS:-", "AUTH_INVALID_CREDENTIALS:3",
                "AUTH_INVALID_CREDENTIALS:2", "AUTH_INVALID_CREDENTIALS:1", "AUTH_ACCOUNT_LOCKED:-");
        assertThat(unknown).isEqualTo(known);

        // Even the right password is refused while the lock lasts.
        auth.loginRaw(account.employeeNumber(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isLocked())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andExpect(jsonPath("$.code").value("AUTH_ACCOUNT_LOCKED"));
        assertThat(jdbc.queryForObject("select locked_until is not null from users where id = ?", Boolean.class,
                account.userId())).isTrue();
    }

    @Test
    void disabledAccountIsRefusedOnlyAfterTheRightPassword() throws Exception {
        Account disabled = data.account(false, "EMPLOYEE");

        auth.loginRaw(disabled.email(), "wrong-password", "d", AuthTestClient.randomIp())
                .andExpect(jsonPath("$.code").value("AUTH_INVALID_CREDENTIALS"));
        auth.loginRaw(disabled.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("AUTH_ACCOUNT_DISABLED"));
    }

    @Test
    void tooManyLoginsFromOneAddressAreRateLimited() throws Exception {
        String ip = AuthTestClient.randomIp();
        // Windows are whole minutes, so the run may cross one boundary: within 41 attempts the limit of 20
        // per minute must trip, and never before the 21st attempt (exact window rules: RequestThrottleTest).
        int firstRefused = -1;
        for (int i = 0; i < 41 && firstRefused < 0; i++) {
            MvcResult result = auth.loginRaw("nobody-" + i + "@example.test", "x", "d", ip).andReturn();
            if (result.getResponse().getStatus() == 429) {
                firstRefused = i;
                assertThat(result.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
                assertThat(result.getResponse().getContentAsString()).contains("\"code\":\"RATE_LIMITED\"");
            }
        }
        assertThat(firstRefused).isGreaterThanOrEqualTo(20);
    }

    @Test
    void refreshRotatesAndReuseRevokesTheWholeFamily() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        Tokens second = auth.refresh(first);
        Tokens third = auth.refresh(second);
        assertThat(third.refreshToken()).isNotEqualTo(second.refreshToken());

        // "first" was rotated and its successor already used: that is reuse.
        auth.refreshRaw(first.refreshToken(), first.deviceId())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        // The family is gone, including the newest token.
        auth.refreshRaw(third.refreshToken(), third.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        assertThat(jdbc.queryForObject("""
                select count(*) from refresh_tokens where user_id = ? and revoked_reason = 'REUSE_DETECTED'""",
                Integer.class, account.userId())).isEqualTo(1);
    }

    @Test
    void retryAfterALostRefreshResponseIsAccepted() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        auth.refresh(first);

        // The app never received that response and retries with the same token.
        Tokens retried = auth.refresh(first);

        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, retried.bearer())).andExpect(status().isOk());
        auth.refresh(retried);
    }

    @Test
    void oldTokenHoursLaterContinuesTheFamilyWhileItsSuccessorIsUnused() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        auth.refresh(first);
        // The app died before saving that response and is reopened two hours later.
        ageRotation(first, "2 hours");

        Tokens reopened = auth.refresh(first);

        assertThat(familyOf(reopened)).isEqualTo(familyOf(first));
        mvc.perform(get("/api/v1/me").header(HttpHeaders.AUTHORIZATION, reopened.bearer())).andExpect(status().isOk());
        auth.refresh(reopened);
        assertThat(reuseRevocations(account)).isZero();
    }

    @Test
    void oldTokenAfterItsSuccessorWasUsedRevokesTheFamily() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        Tokens second = auth.refresh(first);
        Tokens third = auth.refresh(second);
        ageRotation(first, "2 hours");

        auth.refreshRaw(first.refreshToken(), first.deviceId())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.refreshRaw(third.refreshToken(), third.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        assertThat(reuseRevocations(account)).isPositive();
    }

    @Test
    void oldTokenAfterTheGraceRevokesTheFamily() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        Tokens second = auth.refresh(first);
        ageRotation(first, "8 days");

        auth.refreshRaw(first.refreshToken(), first.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        // The unused successor dies with the family.
        auth.refreshRaw(second.refreshToken(), second.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        assertThat(reuseRevocations(account)).isPositive();
    }

    @Test
    void repeatedRetriesWithTheSameOldTokenWorkUntilANewerTokenIsUsed() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        auth.refresh(first);
        // Two crashes in a row before the app could save the new token.
        auth.refresh(first);
        Tokens third = auth.refresh(first);

        Tokens used = auth.refresh(third);

        auth.refreshRaw(first.refreshToken(), first.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.refreshRaw(used.refreshToken(), used.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
    }

    @Test
    void oldTokenFromAnotherDeviceRevokesTheFamily() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens first = auth.login(account.email(), TestData.PASSWORD);
        Tokens second = auth.refresh(first);

        auth.refreshRaw(first.refreshToken(), "another-device")
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.refreshRaw(second.refreshToken(), second.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
    }

    @Test
    void refreshFromAnotherDeviceIsRefused() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens tokens = auth.login(account.email(), TestData.PASSWORD);

        auth.refreshRaw(tokens.refreshToken(), "some-other-device")
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.refreshRaw(tokens.refreshToken(), tokens.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
    }

    @Test
    void logoutEndsTheSession() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens tokens = auth.login(account.email(), TestData.PASSWORD);

        mvc.perform(post("/api/v1/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + tokens.refreshToken() + "\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"unknown\"}"))
                .andExpect(status().isNoContent());

        auth.refreshRaw(tokens.refreshToken(), tokens.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        assertThat(events.stream(DeviceSignedOut.class))
                .as("only the known token's device is signed out")
                .singleElement()
                .extracting(DeviceSignedOut::deviceId)
                .isEqualTo(tokens.deviceId());
    }

    @Test
    void passwordChangeKeepsThisSessionAndEndsTheOthers() throws Exception {
        Account account = data.account("EMPLOYEE");
        Tokens phone = auth.login(account.email(), TestData.PASSWORD);
        Tokens tablet = auth.login(account.email(), TestData.PASSWORD);

        mvc.perform(post("/api/v1/auth/password").header(HttpHeaders.AUTHORIZATION, phone.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"not-it\",\"newPassword\":\"lantern-quarry-58\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("currentPassword"));
        mvc.perform(post("/api/v1/auth/password").header(HttpHeaders.AUTHORIZATION, phone.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + TestData.PASSWORD + "\",\"newPassword\":\"lantern-quarry-58\"}"))
                .andExpect(status().isNoContent());

        auth.refresh(phone);
        auth.refreshRaw(tablet.refreshToken(), tablet.deviceId())
                .andExpect(jsonPath("$.code").value("AUTH_REFRESH_INVALID"));
        auth.loginRaw(account.email(), TestData.PASSWORD, "d", AuthTestClient.randomIp())
                .andExpect(jsonPath("$.code").value("AUTH_INVALID_CREDENTIALS"));
        auth.login(account.email(), "lantern-quarry-58");
    }

    /** Moves the rotation of the token back in time, as if the app was reopened that much later. */
    private void ageRotation(Tokens tokens, String interval) {
        int updated = jdbc.update("update refresh_tokens set revoked_at = revoked_at - cast(? as interval) "
                + "where token_hash = ? and revoked_reason = 'ROTATED'", interval, TokenHashing.sha256(tokens.refreshToken()));
        assertThat(updated).isEqualTo(1);
    }

    private UUID familyOf(Tokens tokens) {
        return jdbc.queryForObject("select family_id from refresh_tokens where token_hash = ?", UUID.class,
                TokenHashing.sha256(tokens.refreshToken()));
    }

    private int reuseRevocations(Account account) {
        return jdbc.queryForObject("select count(*) from refresh_tokens where user_id = ? "
                + "and revoked_reason = 'REUSE_DETECTED'", Integer.class, account.userId());
    }

    private List<String> failFiveTimes(String login) throws Exception {
        List<String> outcomes = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            MvcResult result = auth.loginRaw(login, "wrong-password", "d", AuthTestClient.randomIp()).andReturn();
            String body = result.getResponse().getContentAsString();
            String code = body.replaceAll(".*\"code\":\"([A-Z_]+)\".*", "$1");
            String remaining = body.contains("remainingAttempts")
                    ? body.replaceAll(".*\"remainingAttempts\":(\\d+).*", "$1") : "-";
            outcomes.add(code + ":" + remaining);
        }
        return outcomes;
    }
}
