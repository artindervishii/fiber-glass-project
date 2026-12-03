package com.fiberglassaa.common.web;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Talks to the real embedded Tomcat (MockMvc skips its valves): an echo of what the application sees as the
 * client's address and scheme, and sign-in attempts with a chosen X-Forwarded-For.
 */
final class ForwardedHeadersTestSupport {

    static final String ECHO = "/api/v1/test-only/forwarded";

    private final HttpClient http = HttpClient.newHttpClient();
    private final int port;
    private final String bearer;

    ForwardedHeadersTestSupport(int port, TestData data, TestTokens tokens) {
        this.port = port;
        Account account = data.account("EMPLOYEE");
        this.bearer = TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), "EMPLOYEE"));
    }

    /** The echo as seen behind {@code forwardedFor} and {@code forwardedProto} (either may be null). */
    Echo echo(String forwardedFor, String forwardedProto) throws IOException, InterruptedException {
        HttpRequest.Builder request = HttpRequest.newBuilder(uri(ECHO)).header("Authorization", bearer).GET();
        if (forwardedFor != null) {
            request.header("X-Forwarded-For", forwardedFor);
        }
        if (forwardedProto != null) {
            request.header("X-Forwarded-Proto", forwardedProto);
        }
        String body = http.send(request.build(), HttpResponse.BodyHandlers.ofString()).body();
        return new Echo(JsonPath.read(body, "$.remoteAddr"), JsonPath.read(body, "$.scheme"),
                JsonPath.read(body, "$.secure"));
    }

    /** A failed sign-in for an unknown login from {@code forwardedFor}; returns the HTTP status. */
    int failedLogin(String forwardedFor) throws IOException, InterruptedException {
        String body = "{\"login\":\"nobody-" + UUID.randomUUID() + "\",\"password\":\"wrong-password\","
                + "\"deviceId\":\"forwarded-test\"}";
        HttpRequest request = HttpRequest.newBuilder(uri("/api/v1/auth/login"))
                .header("Content-Type", "application/json")
                .header("X-Forwarded-For", forwardedFor)
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        return http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    record Echo(String remoteAddr, String scheme, boolean secure) {

        boolean isLoopback() {
            return remoteAddr.equals("127.0.0.1") || remoteAddr.equals("0:0:0:0:0:0:0:1") || remoteAddr.equals("::1");
        }
    }

    /** Test-only endpoint; never part of the application. */
    @TestConfiguration(proxyBeanMethods = false)
    static class EchoConfiguration {

        @RestController
        static class EchoController {

            @GetMapping(ECHO)
            Map<String, Object> echo(HttpServletRequest request) {
                return Map.of("remoteAddr", request.getRemoteAddr(), "scheme", request.getScheme(),
                        "secure", request.isSecure());
            }
        }
    }
}
