package com.fiberglassaa.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class JwtConfigTest {

    @Test
    void rejectsMissingSecret() {
        assertThatThrownBy(() -> JwtConfig.signingKey(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET is not set");
        assertThatThrownBy(() -> JwtConfig.signingKey("   "))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void rejectsSecretShorterThan32Bytes() {
        assertThatThrownBy(() -> JwtConfig.signingKey("a".repeat(31)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("at least 32 bytes");
    }

    @Test
    void acceptsSecretOf32Bytes() {
        assertThat(JwtConfig.signingKey("a".repeat(32)).getAlgorithm()).isEqualTo("HmacSHA256");
    }
}
