package com.fiberglassaa.common.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.GreenMailConfiguration;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.TestcontainersConfiguration;
import com.fiberglassaa.common.web.ForwardedHeadersTestSupport.Echo;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;

/**
 * With the default TRUSTED_PROXIES (loopback only), a proxy on the same host is trusted: the client address and
 * scheme it forwards are used, and the sign-in throttle counts each forwarded client on its own.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import({TestcontainersConfiguration.class, GreenMailConfiguration.class, TestTokens.class, TestData.class,
        ForwardedHeadersTestSupport.EchoConfiguration.class})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TrustedProxyHeadersTest {

    @LocalServerPort
    int port;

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
    void aTrustedProxysForwardedAddressAndSchemeAreUsed() throws Exception {
        Echo forwarded = server.echo("203.0.113.7", "https");
        assertThat(forwarded.remoteAddr()).isEqualTo("203.0.113.7");
        assertThat(forwarded.scheme()).isEqualTo("https");
        assertThat(forwarded.secure()).isTrue();

        // Only the entry the trusted proxy added counts; whatever the client put in front of it is ignored.
        assertThat(server.echo("198.51.100.1, 203.0.113.9", null).remoteAddr()).isEqualTo("203.0.113.9");

        Echo direct = server.echo(null, null);
        assertThat(direct.isLoopback()).isTrue();
        assertThat(direct.secure()).isFalse();
    }

    @Test
    void theSignInThrottleCountsEachForwardedClientOnItsOwn() throws Exception {
        for (int i = 0; i < 25; i++) {
            assertThat(server.failedLogin("203.0.113." + (100 + i))).isEqualTo(401);
        }
    }
}
