package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class RequestThrottleTest {

    private static final Instant MINUTE_START = Instant.parse("2026-12-01T07:00:00Z");

    private final RequestThrottle throttle = new RequestThrottle(
            new AuthProperties(5, Duration.ofMinutes(15), Duration.ofMinutes(15), 3, 20, 10, Duration.ofDays(7)));

    @Test
    void the21stRequestWithinAMinuteIsRefusedUntilTheNextMinute() {
        for (int i = 0; i < 20; i++) {
            assertThat(throttle.tryAcquire("10.0.0.1", MINUTE_START.plusSeconds(i))).isEmpty();
        }

        assertThat(throttle.tryAcquire("10.0.0.1", MINUTE_START.plusSeconds(45))).hasValue(15);
        assertThat(throttle.tryAcquire("10.0.0.2", MINUTE_START.plusSeconds(45))).isEmpty();
        assertThat(throttle.tryAcquire("10.0.0.1", MINUTE_START.plusSeconds(60))).isEmpty();
    }
}
