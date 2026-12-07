package com.fiberglassaa.identity;

import com.fiberglassaa.common.error.FieldErrorCode;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * The rules for every password a person or an administrator sets (NIST SP 800-63B): a length range and no easily
 * guessed values; no composition rules. The company decides the minimum length; at most 64 characters and 72 bytes
 * of UTF-8, the input limit of BCrypt.
 * <ul>
 *   <li>{@code TOO_SHORT} / {@code TOO_LONG}: outside the length range;</li>
 *   <li>{@code INVALID}: easily guessed — a common password or word with digits or symbols around it, one repeated
 *   character, a run such as {@code 12345678}, or the person's own employee number, email name, first or last
 *   name.</li>
 * </ul>
 */
public final class PasswordRules {

    public static final int MAX_LENGTH = 64;
    static final int MAX_BYTES = 72;
    /** Personal words shorter than this are not looked for (too many false matches). */
    private static final int MIN_PERSONAL_WORD = 4;
    /** Alphabet, digits and keyboard rows (US and German); a run may wrap around, as in "7890123". */
    private static final List<String> SEQUENCES = List.of("abcdefghijklmnopqrstuvwxyz", "0123456789", "qwertyuiop",
            "asdfghjkl", "zxcvbnm", "qwertzuiop", "yxcvbnm");
    private static final int MIN_SEQUENCE = 4;
    private static final Set<String> COMMON = load();

    private PasswordRules() {
    }

    /** Words about the account holder a password must not contain. Blank or missing parts are skipped. */
    public record Personal(@Nullable String employeeNumber, @Nullable String email, @Nullable String firstName,
                           @Nullable String lastName) {

        public static final Personal NONE = new Personal(null, null, null, null);

        Set<String> words() {
            Set<String> words = new HashSet<>();
            add(words, employeeNumber);
            if (employeeNumber != null) {
                add(words, employeeNumber.replaceAll("[^\\p{L}\\p{N}]", ""));
            }
            if (email != null && email.contains("@")) {
                String name = email.substring(0, email.indexOf('@'));
                add(words, name);
                for (String part : name.split("[._+-]")) {
                    add(words, part);
                }
            }
            add(words, firstName);
            add(words, lastName);
            return words;
        }

        private static void add(Set<String> words, @Nullable String word) {
            if (word != null && word.strip().length() >= MIN_PERSONAL_WORD) {
                words.add(fold(word.strip()));
            }
        }
    }

    /** The first rule the password breaks, if any. */
    public static Optional<FieldErrorCode> check(String password, int minLength, Personal personal) {
        int length = password.codePointCount(0, password.length());
        if (length < minLength) {
            return Optional.of(FieldErrorCode.TOO_SHORT);
        }
        if (length > MAX_LENGTH || password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            return Optional.of(FieldErrorCode.TOO_LONG);
        }
        if (guessable(password, personal)) {
            return Optional.of(FieldErrorCode.INVALID);
        }
        return Optional.empty();
    }

    static boolean guessable(String password, Personal personal) {
        String folded = fold(password);
        if (folded.codePoints().distinct().count() <= 2) {
            return true;
        }
        String compact = folded.replaceAll("[^\\p{L}\\p{N}]", "");
        String core = deLeet(trimEnds(folded));
        String compactCore = core.replaceAll("[^\\p{L}\\p{N}]", "");
        if (sequence(compact) || sequence(compactCore)) {
            return true;
        }
        if (COMMON.contains(folded) || COMMON.contains(compact) || COMMON.contains(core)
                || COMMON.contains(compactCore)) {
            return true;
        }
        return containsAny(folded, personal.words()) || containsAny(compact, personal.words());
    }

    /** A run along the alphabet, the digits or a keyboard row, forwards or backwards, such as "lkjhgfdsa". */
    private static boolean sequence(String value) {
        if (value.length() < MIN_SEQUENCE) {
            return false;
        }
        String reversed = new StringBuilder(value).reverse().toString();
        for (String row : SEQUENCES) {
            String wrapped = row.repeat(value.length() / row.length() + 2);
            if (wrapped.contains(value) || wrapped.contains(reversed)) {
                return true;
            }
        }
        return false;
    }

    private static boolean containsAny(String value, Collection<String> words) {
        return words.stream().filter(Objects::nonNull).anyMatch(value::contains);
    }

    /** Lower case without accents, so "Passwört" and "passwort" compare equal. */
    static String fold(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    /** Drops digits and symbols around a word: "!Sommer2026" becomes "sommer". */
    private static String trimEnds(String value) {
        return value.replaceAll("^[^\\p{L}]+", "").replaceAll("[^\\p{L}]+$", "");
    }

    private static String deLeet(String value) {
        return value.replace('@', 'a').replace('4', 'a').replace('0', 'o').replace('3', 'e').replace('1', 'i')
                .replace('!', 'i').replace('$', 's').replace('5', 's').replace('7', 't');
    }

    private static Set<String> load() {
        Set<String> words = new HashSet<>();
        try (InputStream in = PasswordRules.class.getResourceAsStream("common-passwords.txt")) {
            if (in == null) {
                throw new IllegalStateException("common-passwords.txt is missing");
            }
            BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
            String line;
            while ((line = reader.readLine()) != null) {
                String word = line.strip();
                if (!word.isEmpty() && !word.startsWith("#")) {
                    words.add(fold(word));
                }
            }
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        return Set.copyOf(words);
    }
}
