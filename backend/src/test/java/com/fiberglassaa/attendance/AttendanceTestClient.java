package com.fiberglassaa.attendance;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Calls the attendance, timesheet and correction endpoints like the app does, with tokens on the test clock. */
@TestComponent
public class AttendanceTestClient {

    private final MockMvc mvc;
    private final JsonMapper json;
    private final TestTokens tokens;
    private final MutableClock clock;

    public AttendanceTestClient(MockMvc mvc, JsonMapper json, TestTokens tokens, MutableClock clock) {
        this.mvc = mvc;
        this.json = json;
        this.tokens = tokens;
        this.clock = clock;
    }

    /** A bearer token valid at the test clock's current time. */
    public String bearer(TestData.Account account, String... roles) {
        Instant now = clock.instant();
        return TestTokens.bearer(tokens.token(account.userId(), account.employeeId(), now.minusSeconds(60),
                now.plus(Duration.ofHours(1)), roles));
    }

    public String employee(TestData.Account account) {
        return bearer(account, "EMPLOYEE");
    }

    public ResultActions syncRaw(String bearer, Instant sentAt, List<Map<String, Object>> events) throws Exception {
        Map<String, Object> body = Map.of("deviceId", "device-1", "sentAt", sentAt.toString(), "events", events);
        return mvc.perform(post("/api/v1/me/attendance/events/sync").header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    /** Syncs at the clock's current time and returns the response body. */
    public String sync(String bearer, List<Map<String, Object>> events) throws Exception {
        return syncRaw(bearer, clock.instant(), events).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
    }

    @SafeVarargs
    public final String sync(TestData.Account account, Map<String, Object>... events) throws Exception {
        return sync(employee(account), List.of(events));
    }

    public ResultActions getRaw(String bearer, String url, Object... vars) throws Exception {
        return mvc.perform(get(url, vars).header(HttpHeaders.AUTHORIZATION, bearer));
    }

    public String fetch(String bearer, String url, Object... vars) throws Exception {
        return getRaw(bearer, url, vars).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    public ResultActions postRaw(String bearer, String url, Object body, Object... vars) throws Exception {
        return mvc.perform(post(url, vars).header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    public String myStatus(TestData.Account account) throws Exception {
        return fetch(employee(account), "/api/v1/me/attendance/status");
    }

    public String day(TestData.Account account, String date) throws Exception {
        return fetch(employee(account), "/api/v1/me/timesheets/days/{date}", date);
    }

    public static <T> T read(String body, String path) {
        return JsonPath.read(body, path);
    }

    /** An event at a Berlin wall-clock time. */
    public static Map<String, Object> event(AttendanceEventType type, String berlinTime) {
        return event(type, MutableClock.berlin(berlinTime));
    }

    public static Map<String, Object> event(AttendanceEventType type, Instant at) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("clientEventId", UUID.randomUUID().toString());
        event.put("type", type.name());
        event.put("occurredAt", at.toString());
        event.put("timeZone", "Europe/Berlin");
        return event;
    }

    /** WORK_START or WORK_STOP with a captured location. */
    public static Map<String, Object> located(AttendanceEventType type, String berlinTime, @Nullable UUID jobSiteId) {
        Map<String, Object> event = event(type, berlinTime);
        event.put("location", Map.of("status", "CAPTURED", "latitude", 51.36121, "longitude", 12.36342,
                "accuracyMeters", 8.5, "address", "Georg-Schumann-Straße 118, Leipzig"));
        if (jobSiteId != null) {
            event.put("jobSiteId", jobSiteId.toString());
        }
        return event;
    }

    public static Map<String, Object> located(AttendanceEventType type, String berlinTime) {
        return located(type, berlinTime, null);
    }
}
