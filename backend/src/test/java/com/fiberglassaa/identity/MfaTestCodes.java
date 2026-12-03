package com.fiberglassaa.identity;

import java.time.Instant;

/** Authenticator codes for tests, computed from the Base32 secret a setup returned. */
public final class MfaTestCodes {

    private MfaTestCodes() {
    }

    /** The code of the current 30-second step plus {@code offset} steps (the server accepts -1, 0 and +1). */
    public static String code(String base32Secret, int offset) {
        return Totp.code(Base32.decode(base32Secret), Totp.step(Instant.now()) + offset);
    }

    /** The 30-second step the server is in now. */
    public static long currentStep() {
        return Totp.step(Instant.now());
    }

    /** The code of one given step. */
    public static String codeAt(String base32Secret, long step) {
        return Totp.code(Base32.decode(base32Secret), step);
    }

    /** A well-formed code that matches none of the steps the server would accept right now. */
    public static String wrongCode(String base32Secret) {
        byte[] key = Base32.decode(base32Secret);
        long now = Totp.step(Instant.now());
        for (int candidate = 0; ; candidate++) {
            String code = String.format("%06d", (candidate * 7919) % 1_000_000);
            boolean matches = false;
            for (long step = now - 2; step <= now + 2; step++) {
                matches |= Totp.code(key, step).equals(code);
            }
            if (!matches) {
                return code;
            }
        }
    }
}
