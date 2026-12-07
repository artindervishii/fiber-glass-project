package com.fiberglassaa.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class LoginAttemptTrackerTest {

    private static final Instant T0 = Instant.parse("2026-11-30T07:00:00Z");

    private final LoginAttemptTracker tracker = new LoginAttemptTracker(
            new AuthProperties(5, Duration.ofMinutes(15), Duration.ofMinutes(15), 3, 20, 10, Duration.ofSeconds(30)));

    @Test
    void locksAfterTheFifthFailureAndCountsDown() {
        assertThat(tracker.recordFailure("fg-2041", T0).remainingAttempts()).isEqualTo(4);
        assertThat(tracker.recordFailure("fg-2041", T0.plusSeconds(1)).remainingAttempts()).isEqualTo(3);
        assertThat(tracker.recordFailure("fg-2041", T0.plusSeconds(2)).remainingAttempts()).isEqualTo(2);
        assertThat(tracker.recordFailure("fg-2041", T0.plusSeconds(3)).remainingAttempts()).isEqualTo(1);

        LoginAttemptTracker.Failure fifth = tracker.recordFailure("fg-2041", T0.plusSeconds(4));

        assertThat(fifth.locked()).isTrue();
        assertThat(fifth.lockedUntil()).isEqualTo(T0.plusSeconds(4).plus(Duration.ofMinutes(15)));
        assertThat(tracker.lockedUntil("fg-2041", T0.plusSeconds(5))).isPresent();
        assertThat(tracker.lockedUntil("other", T0.plusSeconds(5))).isEmpty();
    }

    @Test
    void lockExpiresAndCountingStartsAgain() {
        for (int i = 0; i < 5; i++) {
            tracker.recordFailure("a@example.test", T0);
        }
        Instant afterLock = T0.plus(Duration.ofMinutes(16));

        assertThat(tracker.lockedUntil("a@example.test", afterLock)).isEmpty();
        assertThat(tracker.recordFailure("a@example.test", afterLock).remainingAttempts()).isEqualTo(4);
    }

    @Test
    void failuresOutsideTheWindowAreForgotten() {
        tracker.recordFailure("x", T0);
        tracker.recordFailure("x", T0.plusSeconds(60));

        assertThat(tracker.recordFailure("x", T0.plus(Duration.ofMinutes(16))).remainingAttempts()).isEqualTo(4);
    }

    @Test
    void resetClearsFailures() {
        tracker.recordFailure("y", T0);
        tracker.reset("y");

        assertThat(tracker.recordFailure("y", T0.plusSeconds(1)).remainingAttempts()).isEqualTo(4);
    }
}
