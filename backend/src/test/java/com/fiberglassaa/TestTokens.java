package com.fiberglassaa;

import com.fiberglassaa.common.security.AppSecurityProperties;
import com.fiberglassaa.common.security.JwtClaims;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;

/** Issues access tokens the way the auth module does, for tests that need an authenticated caller. */
@TestComponent
public class TestTokens {

    private final JwtEncoder encoder;
    private final AppSecurityProperties properties;

    public TestTokens(JwtEncoder encoder, AppSecurityProperties properties) {
        this.encoder = encoder;
        this.properties = properties;
    }

    /** A dashboard (WEB) session's token: it reaches every endpoint the roles allow. */
    public String accessToken(UUID userId, UUID employeeId, String... roles) {
        Instant now = Instant.now();
        return token(userId, employeeId, now, now.plus(properties.jwt().accessTokenTtl()), roles);
    }

    /** The employee app's token: it reaches only /auth, /me and document content. */
    public String appAccessToken(UUID userId, UUID employeeId, String... roles) {
        Instant now = Instant.now();
        return token("MOBILE", userId, employeeId, now, now.plus(properties.jwt().accessTokenTtl()), roles);
    }

    public String token(UUID userId, UUID employeeId, Instant issuedAt, Instant expiresAt, String... roles) {
        return token(JwtClaims.CLIENT_TYPE_WEB, userId, employeeId, issuedAt, expiresAt, roles);
    }

    private String token(String clientType, UUID userId, UUID employeeId, Instant issuedAt, Instant expiresAt,
                         String... roles) {
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(properties.jwt().issuer())
                .subject(userId.toString())
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .claim(JwtClaims.ROLES, List.of(roles))
                .claim(JwtClaims.CLIENT_TYPE, clientType);
        if (employeeId != null) {
            claims.claim(JwtClaims.EMPLOYEE_ID, employeeId.toString());
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }

    public static String bearer(String token) {
        return "Bearer " + token;
    }
}
