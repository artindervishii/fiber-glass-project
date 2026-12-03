package com.fiberglassaa.identity;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Time-based one-time passwords (RFC 6238 over HOTP, RFC 4226): HMAC-SHA1, 30-second steps, 6 digits, the
 * parameters every authenticator app supports.
 */
public final class Totp {

    public static final int DIGITS = 6;
    public static final int PERIOD_SECONDS = 30;
    public static final String ALGORITHM = "SHA1";
    private static final int MODULUS = 1_000_000;

    private Totp() {
    }

    /** The 30-second step an instant falls in. */
    public static long step(Instant instant) {
        return Math.floorDiv(instant.getEpochSecond(), PERIOD_SECONDS);
    }

    /** The 6-digit code of a step, zero-padded. */
    public static String code(byte[] key, long step) {
        return String.format("%06d", truncate(hmac(key, step)) % MODULUS);
    }

    /**
     * The step whose code matches, looking {@code window} steps before and after {@code currentStep} (clock drift),
     * nearest first; steps up to {@code lastUsedStep} never match, so each code works once.
     */
    public static OptionalLong match(byte[] key, String code, long currentStep, int window, long lastUsedStep) {
        String normalised = code.replace(" ", "");
        if (normalised.length() != DIGITS || !normalised.chars().allMatch(Character::isDigit)) {
            return OptionalLong.empty();
        }
        byte[] given = normalised.getBytes(StandardCharsets.US_ASCII);
        for (int distance = 0; distance <= window; distance++) {
            for (long step : distance == 0 ? new long[] {currentStep} : new long[] {currentStep - distance,
                    currentStep + distance}) {
                if (step > lastUsedStep
                        && MessageDigest.isEqual(given, code(key, step).getBytes(StandardCharsets.US_ASCII))) {
                    return OptionalLong.of(step);
                }
            }
        }
        return OptionalLong.empty();
    }

    private static byte[] hmac(byte[] key, long step) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            return mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HmacSHA1 is not available", ex);
        }
    }

    /** RFC 4226 dynamic truncation to a 31-bit number. */
    static int truncate(byte[] hash) {
        int offset = hash[hash.length - 1] & 0x0f;
        return ((hash[offset] & 0x7f) << 24) | ((hash[offset + 1] & 0xff) << 16)
                | ((hash[offset + 2] & 0xff) << 8) | (hash[offset + 3] & 0xff);
    }
}
