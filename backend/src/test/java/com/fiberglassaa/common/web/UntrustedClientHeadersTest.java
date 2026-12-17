package com.fiberglassaa.common.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.GreenMailConfiguration;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.TestcontainersConfiguration;
import com.fiberglassaa.common.web.ForwardedHeadersTestSupport.Echo;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

/**
 * When the caller is not a trusted proxy (here only 192.0.2.1 is), its X-Forwarded-* headers are ignored: the
 * application sees the real connection, and faking a new address on every attempt does not get around the
 * per-address sign-in throttle.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "server.tomcat.remoteip.internal-proxies=192\\.0\\.2\\.1")
@ActiveProfiles("test")
@Import({TestcontainersConfiguration.class, GreenMailConfiguration.class, TestTokens.class, TestData.class,
        ForwardedHeadersTestSupport.EchoConfiguration.class, UntrustedClientHeadersTest.StoppedClock.class})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class UntrustedClientHeadersTest {

    /** The sign-in throttle counts whole clock minutes: a clock that stands still keeps every attempt in one. */
    @TestConfiguration(proxyBeanMethods = false)
    static class StoppedClock {

        @Bean
        @Primary
        Clock stoppedClock() {
            return Clock.fixed(Instant.now(), ZoneOffset.UTC);
        }
    }

    @LocalServerPort
    int port;

    @Value("${app.auth.login-requests-per-minute}")
    int loginRequestsPerMinute;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    ForwardedHeadersTestSupport server;

    @BeforeEach
    void setUp() {
        server = new ForwardedHeadersTestSupport(port, data, tokens);
    }

    @Test
    void anUntrustedClientsForwardedHeadersAreIgnored() throws Exception {
        Echo echo = server.echo("203.0.113.7", "https");
        assertThat(echo.isLoopback()).isTrue();
        assertThat(echo.scheme()).isEqualTo("http");
        assertThat(echo.secure()).isFalse();
    }

    @Test
    void theSignInThrottleKeysOnTheRealAddress() throws Exception {
        for (int i = 0; i < loginRequestsPerMinute; i++) {
            assertThat(server.failedLogin("203.0.113." + (100 + i))).isEqualTo(401);
        }
        assertThat(server.failedLogin("203.0.113.250")).isEqualTo(429);
    }
}
