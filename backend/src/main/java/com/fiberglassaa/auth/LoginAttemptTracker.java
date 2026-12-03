package com.fiberglassaa.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Failed logins per normalised login, whether or not an account exists, so known and unknown logins
 * get identical answers. In memory: the app runs as a single instance.
 */
@Component
public class LoginAttemptTracker {

    private static final int CLEANUP_THRESHOLD = 10_000;

    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();
    private final int maxFailures;
    private final Duration window;
    private final Duration lockDuration;

    @Autowired
    public LoginAttemptTracker(AuthProperties properties) {
        this(properties.maxFailedAttempts(), properties.failureWindow(), properties.lockDuration());
    }

    /** A tracker with its own limit, e.g. for wrong second-step codes. */
    LoginAttemptTracker(int maxFailures, Duration window, Duration lockDuration) {
        this.maxFailures = maxFailures;
        this.window = window;
        this.lockDuration = lockDuration;
    }

    /** Result of a failed attempt: {@code lockedUntil} is set when this failure triggered or hit a lock. */
    public record Failure(int failures, int remainingAttempts, @Nullable Instant lockedUntil) {

        public boolean locked() {
            return lockedUntil != null;
        }
    }

    public Optional<Instant> lockedUntil(String login, Instant now) {
        Attempts current = attempts.get(login);
        if (current != null && current.lockedUntil != null && current.lockedUntil.isAfter(now)) {
            return Optional.of(current.lockedUntil);
        }
        return Optional.empty();
    }

    public Failure recordFailure(String login, Instant now) {
        if (attempts.size() > CLEANUP_THRESHOLD) {
            attempts.values().removeIf(entry -> entry.isStale(now, window));
        }
        Attempts updated = attempts.compute(login, (key, current) -> {
            Attempts next = current == null || current.isStale(now, window) ? new Attempts(now) : current.copy();
            if (next.lockedUntil != null && next.lockedUntil.isAfter(now)) {
                return next;
            }
            next.failures++;
            if (next.failures >= maxFailures) {
                next.lockedUntil = now.plus(lockDuration);
                next.windowStart = now;
            }
            return next;
        });
        if (updated.lockedUntil != null && updated.lockedUntil.isAfter(now)) {
            return new Failure(maxFailures, 0, updated.lockedUntil);
        }
        return new Failure(updated.failures, maxFailures - updated.failures, null);
    }

    public void reset(String login) {
        attempts.remove(login);
    }

    private static final class Attempts {
        private int failures;
        private Instant windowStart;
        private @Nullable Instant lockedUntil;

        private Attempts(Instant windowStart) {
            this.windowStart = windowStart;
        }

        private Attempts copy() {
            Attempts copy = new Attempts(windowStart);
            copy.failures = failures;
            copy.lockedUntil = lockedUntil;
            return copy;
        }

        /** Window over and no lock running: start counting from zero. */
        private boolean isStale(Instant now, Duration window) {
            boolean lockOver = lockedUntil == null || !lockedUntil.isAfter(now);
            boolean windowOver = !windowStart.plus(window).isAfter(now);
            return lockOver && (windowOver || lockedUntil != null);
        }
    }
}
