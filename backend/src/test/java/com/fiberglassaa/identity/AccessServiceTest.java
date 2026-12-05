package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.common.security.Scope;
import com.fiberglassaa.identity.api.EffectivePermission;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class AccessServiceTest {

    @Test
    void collapsesScopedCodesToTheWidestScopeAndKeepsGlobalOnesWithoutScope() {
        List<EffectivePermission> permissions = AccessService.effectivePermissions(Set.of(
                "leave.read.self", "leave.read.team", "leave.read.all", "leave.approve.team", "attendance.record",
                "employees.manage"));

        assertThat(permissions).containsExactly(
                new EffectivePermission("attendance.record", null),
                new EffectivePermission("employees.manage", null),
                new EffectivePermission("leave.approve", Scope.TEAM),
                new EffectivePermission("leave.read", Scope.ALL));
    }

    @Test
    void selfServiceAloneDoesNotOpenTheDashboard() {
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of(
                "attendance.record", "attendance.read.self", "leave.request", "leave.read.self",
                "documents.upload", "corrections.request")))).isFalse();
        // A foreman who writes site reports in the app doesn't get the dashboard; reading them does.
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of(
                "attendance.record", "sitereports.write", "qualifications.read.self")))).isFalse();
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of("sitereports.read"))))
                .isTrue();
    }

    @Test
    void readingOthersRecordsOrAnAdministrationPermissionOpensTheDashboard() {
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of("timesheets.read.all"))))
                .isTrue();
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of("leave.approve.team"))))
                .isTrue();
        assertThat(AccessService.canUseDashboard(AccessService.effectivePermissions(Set.of("announcements.publish"))))
                .isTrue();
    }
}
