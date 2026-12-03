package com.fiberglassaa.identity;

import com.fiberglassaa.common.security.AppSecurityProperties;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * Encrypts authenticator secrets at rest with AES-256-GCM (random 12-byte IV, stored in front of the ciphertext).
 * The key is {@code app.mfa.encryption-key}, or derived from the JWT secret when that is not set; outside the
 * {@code dev} profile that fallback logs a warning at startup, because rotating the JWT secret would then make every
 * stored authenticator secret unreadable.
 */
@Component
class SecretCipher {

    private static final Logger log = LoggerFactory.getLogger(SecretCipher.class);
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final SecretKeySpec key;
    private final SecureRandom random = new SecureRandom();

    SecretCipher(MfaProperties mfa, AppSecurityProperties security, Environment environment) {
        byte[] material;
        if (mfa.encryptionKey() != null && !mfa.encryptionKey().isBlank()) {
            material = Base64.getDecoder().decode(mfa.encryptionKey().strip());
            if (material.length < 32) {
                throw new IllegalStateException("app.mfa.encryption-key must be at least 32 bytes (base64)");
            }
        } else {
            String jwtSecret = security.jwt().secret();
            if (jwtSecret == null || jwtSecret.isBlank()) {
                throw new IllegalStateException("Set MFA_ENCRYPTION_KEY or JWT_SECRET");
            }
            if (environment.matchesProfiles("dev")) {
                log.info("MFA_ENCRYPTION_KEY is not set; authenticator secrets are encrypted with a key derived "
                        + "from JWT_SECRET");
            } else {
                log.warn("MFA_ENCRYPTION_KEY is not set: authenticator secrets are encrypted with a key derived from "
                        + "JWT_SECRET, and changing JWT_SECRET will make them unreadable. Set MFA_ENCRYPTION_KEY.");
            }
            material = ("fiberglass-aa/mfa-secrets/v1:" + jwtSecret).getBytes(StandardCharsets.UTF_8);
        }
        this.key = new SecretKeySpec(sha256(material), "AES");
    }

    String encrypt(byte[] plain) {
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plain);
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(IV_BYTES + encrypted.length)
                    .put(iv).put(encrypted).array());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Could not encrypt the secret", ex);
        }
    }

    byte[] decrypt(String stored) {
        try {
            byte[] all = Base64.getDecoder().decode(stored);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, all, 0, IV_BYTES));
            return cipher.doFinal(all, IV_BYTES, all.length - IV_BYTES);
        } catch (GeneralSecurityException | IllegalArgumentException ex) {
            throw new IllegalStateException("Could not decrypt a stored secret (wrong key?)", ex);
        }
    }

    private static byte[] sha256(byte[] value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }
}
