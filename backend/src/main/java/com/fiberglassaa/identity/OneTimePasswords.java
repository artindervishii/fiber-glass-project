package com.fiberglassaa.identity;

import java.security.SecureRandom;

/**
 * Readable one-time passwords such as {@code K7mP-2qXw-9tRa} (no 0/O, 1/l/I): three groups of four, and more groups
 * when the company's minimum password length asks for a longer one.
 */
final class OneTimePasswords {

    private static final char[] ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();

    private OneTimePasswords() {
    }

    static String generate(int minLength) {
        StringBuilder password = new StringBuilder(Math.max(14, minLength + 4));
        for (int group = 0; group < 3 || password.length() < minLength; group++) {
            if (group > 0) {
                password.append('-');
            }
            for (int i = 0; i < 4; i++) {
                password.append(ALPHABET[RANDOM.nextInt(ALPHABET.length)]);
            }
        }
        return password.toString();
    }
}
