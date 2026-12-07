package com.fiberglassaa.auth;

import java.time.Instant;
import java.util.Map;
import java.util.OptionalLong;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Fixed one-minute windows of requests per client IP (in memory, single instance). The bean counts logins. */
@Component
public class RequestThrottle {

    private static final int CLEANUP_THRESHOLD = 10_000;

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final int limitPerMinute;

    @Autowired
    public RequestThrottle(AuthProperties properties) {
        this(properties.loginRequestsPerMinute());
    }

    /** A throttle with its own limit (e.g. for the emailed-link endpoints). */
    RequestThrottle(int limitPerMinute) {
        this.limitPerMinute = limitPerMinute;
    }

    /** Counts the request; returns the seconds to wait when the limit is exceeded. */
    public OptionalLong tryAcquire(String clientKey, Instant now) {
        long minute = now.getEpochSecond() / 60;
        if (windows.size() > CLEANUP_THRESHOLD) {
            windows.values().removeIf(window -> window.minute < minute);
        }
        Window window = windows.compute(clientKey, (key, current) ->
                current == null || current.minute != minute ? new Window(minute, 1) : new Window(minute, current.count + 1));
        if (window.count > limitPerMinute) {
            return OptionalLong.of(60 - now.getEpochSecond() % 60);
        }
        return OptionalLong.empty();
    }

    private record Window(long minute, int count) {
    }
}
