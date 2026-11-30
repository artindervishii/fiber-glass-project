package com.fiberglassaa;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Calls the auth endpoints like the app does. Every login comes from its own random client IP. */
@TestComponent
public class AuthTestClient {

    private final MockMvc mvc;
    private final JsonMapper json;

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
