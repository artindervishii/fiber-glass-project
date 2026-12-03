package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.common.security.AppSecurityProperties;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.env.MockEnvironment;

/** RFC 6238 test vectors (SHA-1, last six digits), the matching window, replay protection and secret storage. */
class TotpTest {

    private static final byte[] RFC_KEY = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);

    @ParameterizedTest
    @CsvSource({"59, 287082", "1111111109, 081804", "1111111111, 050471", "1234567890, 005924",
            "2000000000, 279037", "20000000000, 353130"})
    void producesTheRfc6238Codes(long epochSeconds, String expected) {
        assertThat(Totp.code(RFC_KEY, Totp.step(Instant.ofEpochSecond(epochSeconds)))).isEqualTo(expected);
    }

    @Test
    void acceptsOneStepOfDriftEitherSideAndNothingFurther() {
        long now = Totp.step(Instant.ofEpochSecond(1_234_567_890));
        assertThat(Totp.match(RFC_KEY, Totp.code(RFC_KEY, now - 1), now, 1, Long.MIN_VALUE)).hasValue(now - 1);
        assertThat(Totp.match(RFC_KEY, Totp.code(RFC_KEY, now + 1), now, 1, Long.MIN_VALUE)).hasValue(now + 1);
        String farOff = Totp.code(RFC_KEY, now + 2);
        if (!farOff.equals(Totp.code(RFC_KEY, now)) && !farOff.equals(Totp.code(RFC_KEY, now - 1))
                && !farOff.equals(Totp.code(RFC_KEY, now + 1))) {
            assertThat(Totp.match(RFC_KEY, farOff, now, 1, Long.MIN_VALUE)).isEmpty();
        }
    }

    @Test
    void aCodeWorksOnceAndEarlierStepsNeverAgain() {
        long now = Totp.step(Instant.ofEpochSecond(1_234_567_890));
        String code = Totp.code(RFC_KEY, now);
        assertThat(Totp.match(RFC_KEY, code, now, 1, now - 1)).hasValue(now);
        assertThat(Totp.match(RFC_KEY, code, now, 1, now)).isEmpty();
        assertThat(Totp.match(RFC_KEY, Totp.code(RFC_KEY, now - 1), now, 1, now)).isEmpty();
    }

    @Test
    void ignoresSpacesAndRejectsMalformedCodes() {
        long now = Totp.step(Instant.ofEpochSecond(59));
        assertThat(Totp.match(RFC_KEY, "287 082", now, 0, Long.MIN_VALUE)).hasValue(now);
        assertThat(Totp.match(RFC_KEY, "28708", now, 1, Long.MIN_VALUE)).isEmpty();
        assertThat(Totp.match(RFC_KEY, "28708x", now, 1, Long.MIN_VALUE)).isEmpty();
        assertThat(Totp.match(RFC_KEY, "2870822", now, 1, Long.MIN_VALUE)).isEmpty();
    }

    @Test
    void base32RoundTripsLikeAuthenticatorAppsExpect() {
        assertThat(Base32.encode(RFC_KEY)).isEqualTo("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
        assertThat(Base32.decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq")).isEqualTo(RFC_KEY);
        byte[] odd = {1, 2, 3, 4, 5, 6, 7};
        assertThat(Base32.decode(Base32.encode(odd))).isEqualTo(odd);
    }

    @Test
    void recoveryCodesAreComparedWithoutCaseSpacesOrDashes() {
        String code = RecoveryCodes.generate();
        assertThat(code).matches("[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}");
        assertThat(RecoveryCodes.hash(" " + code.toLowerCase().replace("-", " ") + " "))
                .isEqualTo(RecoveryCodes.hash(code));
        assertThat(RecoveryCodes.hash(code)).hasSize(64);
    }

    @Test
    void secretsAreEncryptedAndTamperingIsDetected() {
        String key = Base64.getEncoder().encodeToString(new byte[32]);
        SecretCipher cipher = new SecretCipher(new MfaProperties("test", key, 10, Duration.ofMinutes(5), 5),
                new AppSecurityProperties(false, new AppSecurityProperties.Jwt("unused", "test",
                        Duration.ofMinutes(15), Duration.ofDays(30))), new MockEnvironment());
        String stored = cipher.encrypt(RFC_KEY);
        assertThat(stored).doesNotContain(Base32.encode(RFC_KEY));
        assertThat(cipher.encrypt(RFC_KEY)).isNotEqualTo(stored);
        assertThat(cipher.decrypt(stored)).isEqualTo(RFC_KEY);

        byte[] raw = Base64.getDecoder().decode(stored);
        raw[raw.length - 1] ^= 1;
        assertThatThrownBy(() -> cipher.decrypt(Base64.getEncoder().encodeToString(raw)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aShortEncryptionKeyIsRefused() {
        String key = Base64.getEncoder().encodeToString(new byte[16]);
        assertThatThrownBy(() -> new SecretCipher(new MfaProperties("test", key, 10, Duration.ofMinutes(5), 5),
                new AppSecurityProperties(false, new AppSecurityProperties.Jwt("unused", "test",
                        Duration.ofMinutes(15), Duration.ofDays(30))), new MockEnvironment()))
                .isInstanceOf(IllegalStateException.class);
    }
}
