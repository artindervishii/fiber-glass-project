package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import com.fiberglassaa.common.security.AppSecurityProperties;
import com.fiberglassaa.common.security.JwtClaims;
import com.fiberglassaa.identity.LoginAccount;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

/** Signs HS256 access tokens: sub = user ID, emp, roles, sid (session family), and pcr / msr when set. */
@Component
class AccessTokenIssuer {

    record IssuedAccessToken(String value, Instant expiresAt) {
    }

    private final JwtEncoder encoder;
    private final AppSecurityProperties properties;
    private final SessionLifetimes lifetimes;

    AccessTokenIssuer(JwtEncoder encoder, AppSecurityProperties properties, SessionLifetimes lifetimes) {
        this.encoder = encoder;
        this.properties = properties;
        this.lifetimes = lifetimes;
    }

    IssuedAccessToken issue(LoginAccount account, UUID sessionFamily, ClientType clientType, boolean mfaSetupRequired,
                            Instant now) {
        Instant expiresAt = now.plus(lifetimes.accessToken(clientType));
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(properties.jwt().issuer())
                .subject(account.userId().toString())
                .issuedAt(now)
                .expiresAt(expiresAt)
                .claim(JwtClaims.ROLES, List.copyOf(account.roles()))
                .claim(JwtClaims.SESSION_ID, sessionFamily.toString())
                .claim(JwtClaims.CLIENT_TYPE, clientType.name());
        if (account.employeeId() != null) {
            claims.claim(JwtClaims.EMPLOYEE_ID, account.employeeId().toString());
        }
        if (account.mustChangePassword()) {
            claims.claim(JwtClaims.PASSWORD_CHANGE_REQUIRED, true);
        }
        if (mfaSetupRequired) {
            claims.claim(JwtClaims.MFA_SETUP_REQUIRED, true);
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
        String value = encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
        return new IssuedAccessToken(value, expiresAt);
    }
}
