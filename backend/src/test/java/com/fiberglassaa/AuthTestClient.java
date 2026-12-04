package com.fiberglassaa;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.identity.MfaTestCodes;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Calls the auth endpoints like the app does. Every login comes from its own random client IP. */
@TestComponent
public class AuthTestClient {

    private final MockMvc mvc;
    private final JsonMapper json;
    /** Authenticator secrets this client set up, and the last code step it used, per login. */
    private final Map<String, String> secrets = new ConcurrentHashMap<>();
    private final Map<String, Long> lastSteps = new ConcurrentHashMap<>();

    public AuthTestClient(MockMvc mvc, JsonMapper json) {
        this.mvc = mvc;
        this.json = json;
    }

    public record Tokens(String accessToken, String refreshToken, String deviceId, boolean mustChangePassword) {

        public String bearer() {
            return "Bearer " + accessToken;
        }
    }

    public static String randomIp() {
        ThreadLocalRandom random = ThreadLocalRandom.current();
        return "10." + random.nextInt(256) + "." + random.nextInt(256) + "." + random.nextInt(1, 255);
    }

    public ResultActions loginRaw(String login, String password, String deviceId, String clientIp) throws Exception {
        String body = json.writeValueAsString(Map.of("login", login, "password", password, "deviceId", deviceId,
                "deviceName", "Test phone"));
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(body)
                .with(request -> {
                    request.setRemoteAddr(clientIp);
                    return request;
                }));
    }

    public Tokens login(String login, String password) throws Exception {
        String deviceId = UUID.randomUUID().toString();
        return tokens(loginRaw(login, password, deviceId, randomIp()).andExpect(status().isOk()), deviceId);
    }

    /**
     * Signs in to the dashboard (client type WEB) like its web server does. Where the company policy asks for
     * two-step sign-in, the first sign-in of a login sets up an authenticator, and every sign-in answers the code
     * challenge.
     */
    public Tokens dashboardLogin(String login, String password) throws Exception {
        String deviceId = "browser-" + UUID.randomUUID();
        MvcResult result = webLoginRaw(login, password, deviceId).andReturn();
        Map<?, ?> body = read(result);
        if (result.getResponse().getStatus() == 200 && Boolean.TRUE.equals(body.get("mfaSetupRequired"))) {
            String setupBearer = "Bearer " + body.get("accessToken");
            Map<?, ?> setup = read(mvc.perform(post("/api/v1/auth/mfa/setup")
                    .header(HttpHeaders.AUTHORIZATION, setupBearer)).andExpect(status().isOk()).andReturn());
            String secret = (String) setup.get("secret");
            long step = MfaTestCodes.currentStep() - 1;
            mvc.perform(post("/api/v1/auth/mfa/setup/confirm").header(HttpHeaders.AUTHORIZATION, setupBearer)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("code", MfaTestCodes.codeAt(secret, step)))))
                    .andExpect(status().isOk());
            secrets.put(login, secret);
            lastSteps.put(login, step);
            result = webLoginRaw(login, password, deviceId).andReturn();
            body = read(result);
        }
        if ("AUTH_MFA_REQUIRED".equals(body.get("code"))) {
            // The code check shares the sign-in throttle per client address: each sign-in is its own client.
            String ip = randomIp();
            result = mvc.perform(post("/api/v1/auth/mfa/verify").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("challengeToken", body.get("mfaChallengeToken"),
                            "code", nextCode(login)))).with(request -> {
                                request.setRemoteAddr(ip);
                                return request;
                            })).andExpect(status().isOk()).andReturn();
            body = read(result);
        }
        if (result.getResponse().getStatus() != 200) {
            throw new AssertionError("Dashboard sign-in failed: " + result.getResponse().getContentAsString());
        }
        return new Tokens((String) body.get("accessToken"), (String) body.get("refreshToken"), deviceId,
                Boolean.TRUE.equals(body.get("mustChangePassword")));
    }

    public ResultActions webLoginRaw(String login, String password, String deviceId) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("login", login);
        body.put("password", password);
        body.put("deviceId", deviceId);
        body.put("deviceName", "Firefox on Windows");
        body.put("clientType", "WEB");
        String ip = randomIp();
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)).with(request -> {
                    request.setRemoteAddr(ip);
                    return request;
                }));
    }

    /** A code of a step the server has not seen used for this login yet (it accepts the steps around now). */
    private String nextCode(String login) {
        String secret = secrets.get(login);
        if (secret == null) {
            throw new IllegalStateException("Two-step sign-in of " + login + " was set up outside this client");
        }
        long now = MfaTestCodes.currentStep();
        long step = Math.max(now, lastSteps.getOrDefault(login, now - 1) + 1);
        if (step > now + 1) {
            throw new IllegalStateException("No unused two-step code left this half minute for " + login);
        }
        lastSteps.put(login, step);
        return MfaTestCodes.codeAt(secret, step);
    }

    private Map<?, ?> read(MvcResult result) throws Exception {
        return json.readValue(result.getResponse().getContentAsString(), Map.class);
    }

    public ResultActions refreshRaw(String refreshToken, String deviceId) throws Exception {
        String body = json.writeValueAsString(Map.of("refreshToken", refreshToken, "deviceId", deviceId));
        return mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON).content(body));
    }

    public Tokens refresh(Tokens current) throws Exception {
        return tokens(refreshRaw(current.refreshToken(), current.deviceId()).andExpect(status().isOk()),
                current.deviceId());
    }

    private Tokens tokens(ResultActions result, String deviceId) throws Exception {
        Map<?, ?> response = json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class);
        return new Tokens((String) response.get("accessToken"), (String) response.get("refreshToken"), deviceId,
                Boolean.TRUE.equals(response.get("mustChangePassword")));
    }
}
