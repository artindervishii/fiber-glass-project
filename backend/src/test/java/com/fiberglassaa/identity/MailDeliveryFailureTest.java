package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.AuthTestClient;
import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.io.IOException;
import java.net.ServerSocket;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/**
 * The mail server cannot be reached: sending is retried, then recorded as FAILED, never shown as sent; the link
 * itself is kept, a copied link still onboards the employee, and password changes go through without their email.
 */
@IntegrationTest
@Import(MailDeliveryFailureTest.UnreachableMailServer.class)
class MailDeliveryFailureTest {

    private static final Pattern INVITATION_LINK = Pattern.compile("#token=([A-Za-z0-9_-]{43})");

    @TestConfiguration(proxyBeanMethods = false)
    static class UnreachableMailServer {

        /** A port nothing listens on (taken from the system, then released). */
        @Bean
        @Primary
        JavaMailSender unreachableMailSender() throws IOException {
            int port;
            try (ServerSocket socket = new ServerSocket(0)) {
                port = socket.getLocalPort();
            }
            JavaMailSenderImpl sender = new JavaMailSenderImpl();
            sender.setHost("127.0.0.1");
            sender.setPort(port);
            sender.getJavaMailProperties().put("mail.smtp.connectiontimeout", "1000");
            sender.getJavaMailProperties().put("mail.smtp.timeout", "1000");
            return sender;
        }
    }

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

    @Test
    void anUndeliveredWelcomeEmailIsReportedAndTheEmployeeCanStillBeOnboarded() throws Exception {
        Account hr = data.account("EMPLOYEE", "HR_MANAGER");
        String number = TestData.unique("NOSMTP");
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("employeeNumber", number);
        request.put("firstName", "Ana");
        request.put("lastName", "Offline");
        request.put("email", number.toLowerCase() + "@example.test");
        request.put("onboarding", "INVITATION");
        Map<?, ?> created = body(authed(post("/api/v1/employees"), token(hr), request)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.invitation.deliveryStatus").value("PENDING"))
                .andExpect(jsonPath("$.invitation.delivered").value(false)));
        String employeeId = (String) ((Map<?, ?>) created.get("employee")).get("id");
        UUID userId = UUID.fromString(jdbc.queryForObject("select user_id::text from employees where id = ?::uuid",
                String.class, employeeId));

        awaitDelivery(userId, "FAILED");
        authed(get("/api/v1/employees/" + employeeId), token(hr))
                .andExpect(jsonPath("$.account.setupState").value("INVITATION_PENDING"))
                .andExpect(jsonPath("$.account.invitation.status").value("PENDING"))
                .andExpect(jsonPath("$.account.invitation.deliveryStatus").value("FAILED"))
                .andExpect(jsonPath("$.account.invitation.deliveryUpdatedAt").isString())
                .andExpect(jsonPath("$.account.invitation.delivered").value(false));
        assertThat(jdbc.queryForObject("select count(*) from password_tokens where user_id = ?", Integer.class,
                userId)).isEqualTo(1);

        // Sending again is tried again, and fails again: never a fake success.
        authed(post("/api/v1/employees/" + employeeId + "/invitation"), token(hr))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveryStatus").value("PENDING"));
        awaitDelivery(userId, "FAILED");

        Map<?, ?> copied = body(authed(post("/api/v1/employees/" + employeeId + "/invitation"), token(hr),
                Map.of("delivery", "LINK")).andExpect(status().isOk()));
        Matcher link = INVITATION_LINK.matcher((String) copied.get("activationUrl"));
        assertThat(link.find()).isTrue();
        mvc.perform(post("/api/v1/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("token", link.group(1),
                                "newPassword", "tram-depot-at-dawn-7"))))
                .andExpect(status().isNoContent());

        AuthTestClient.Tokens session = auth.login(number, "tram-depot-at-dawn-7");
        mvc.perform(post("/api/v1/auth/password").header("Authorization", session.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("currentPassword", "tram-depot-at-dawn-7",
                                "newPassword", "harbour-crane-at-noon-3"))))
                .andExpect(status().isNoContent());
        assertThat(auth.login(number, "harbour-crane-at-noon-3").mustChangePassword()).isFalse();
    }

    private void awaitDelivery(UUID userId, String expected) throws Exception {
        long deadline = System.currentTimeMillis() + 15_000;
        List<String> statuses = List.of();
        while (System.currentTimeMillis() < deadline) {
            statuses = jdbc.queryForList("select delivery_status from password_tokens where user_id = ? "
                    + "order by created_at desc limit 1", String.class, userId);
            if (statuses.equals(List.of(expected))) {
                return;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("delivery status stayed " + statuses + ", expected " + expected);
    }

    private String token(Account account) {
        List<String> roles = jdbc.queryForList("select r.code from user_roles ur join roles r on r.id = ur.role_id "
                + "where ur.user_id = ?", String.class, account.userId());
        return tokens.accessToken(account.userId(), account.employeeId(), roles.toArray(String[]::new));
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
