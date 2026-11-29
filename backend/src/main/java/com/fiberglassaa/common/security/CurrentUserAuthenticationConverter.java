package com.fiberglassaa.common.security;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.stereotype.Component;

/** Builds the {@link CurrentUser} from a validated access token. Permissions come from the roles. */
@Component
public class CurrentUserAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final RolePermissionLookup rolePermissions;

    public CurrentUserAuthenticationConverter(RolePermissionLookup rolePermissions) {
        this.rolePermissions = rolePermissions;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        UUID userId = parseUuid(jwt.getSubject());
        String employeeClaim = jwt.getClaimAsString(JwtClaims.EMPLOYEE_ID);
        UUID employeeId = employeeClaim == null ? null : parseUuid(employeeClaim);
        List<String> roleClaim = jwt.getClaimAsStringList(JwtClaims.ROLES);
        Set<String> roles = roleClaim == null ? Set.of() : new HashSet<>(roleClaim);
        Set<String> permissions = rolePermissions.permissionsForRoles(roles);

        List<GrantedAuthority> authorities = new ArrayList<>();
        roles.forEach(role -> authorities.add(new SimpleGrantedAuthority("ROLE_" + role)));
        permissions.forEach(permission -> authorities.add(new SimpleGrantedAuthority(permission)));
        return new CurrentUserAuthentication(new CurrentUser(userId, employeeId, roles, permissions), jwt, authorities);
    }

    private static UUID parseUuid(@Nullable String value) {
        if (value == null) {
            throw new InvalidBearerTokenException("Missing identity claim");
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException ex) {
            throw new InvalidBearerTokenException("Malformed identity claim", ex);
        }
    }
}
