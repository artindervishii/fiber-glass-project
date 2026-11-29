package com.fiberglassaa.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

class AccessScopeTest {

    private static final UUID SUPERVISOR = UUID.randomUUID();
    private static final UUID TEAM_MEMBER = UUID.randomUUID();
    private static final UUID OTHER_EMPLOYEE = UUID.randomUUID();

    /** SUPERVISOR supervises a team containing TEAM_MEMBER (and themself as a member). */
    private final TeamScopeLookup teams = new TeamScopeLookup() {
        @Override
        public Set<UUID> employeesSupervisedBy(UUID supervisorEmployeeId) {
            return supervisorEmployeeId.equals(SUPERVISOR) ? Set.of(TEAM_MEMBER, SUPERVISOR) : Set.of();
        }

        @Override
        public boolean supervises(UUID supervisorEmployeeId, UUID employeeId) {
            return employeesSupervisedBy(supervisorEmployeeId).contains(employeeId);
        }
    };

    private final AccessScope scope = new AccessScope(new CurrentUserProvider(), teams);

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void employeeReachesOnlyOwnRecords() {
        signIn(TEAM_MEMBER, "leave.read.self", "leave.request");

        assertThat(scope.can(ScopedPermission.LEAVE_READ, TEAM_MEMBER)).isTrue();
        assertThat(scope.can(ScopedPermission.LEAVE_READ, OTHER_EMPLOYEE)).isFalse();
        assertThatThrownBy(() -> scope.require(ScopedPermission.LEAVE_READ, OTHER_EMPLOYEE))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).code()).isEqualTo(ErrorCode.FORBIDDEN);
        assertThat(scope.requireSelf(GlobalPermission.LEAVE_REQUEST)).isEqualTo(TEAM_MEMBER);
        assertThat(scope.filterFor(ScopedPermission.LEAVE_READ).employeeIds()).containsExactly(TEAM_MEMBER);
    }

    @Test
    void supervisorReachesOwnTeamButNotOthers() {
        signIn(SUPERVISOR, "leave.read.self", "leave.read.team", "leave.approve.team");

        assertThat(scope.can(ScopedPermission.LEAVE_READ, TEAM_MEMBER)).isTrue();
        assertThat(scope.can(ScopedPermission.LEAVE_READ, SUPERVISOR)).isTrue();
        assertThat(scope.can(ScopedPermission.LEAVE_READ, OTHER_EMPLOYEE)).isFalse();
        assertThat(scope.can(ScopedPermission.LEAVE_APPROVE, TEAM_MEMBER)).isTrue();
        assertThat(scope.can(ScopedPermission.LEAVE_APPROVE, OTHER_EMPLOYEE)).isFalse();
    }

    @Test
    void nobodyReviewsTheirOwnRequests() {
        signIn(SUPERVISOR, "leave.approve.team", "corrections.approve.all");

        assertThat(scope.can(ScopedPermission.LEAVE_APPROVE, SUPERVISOR)).isFalse();
        assertThat(scope.can(ScopedPermission.CORRECTIONS_APPROVE, SUPERVISOR)).isFalse();
        assertThat(scope.can(ScopedPermission.CORRECTIONS_APPROVE, OTHER_EMPLOYEE)).isTrue();

        EmployeeFilter approvals = scope.filterFor(ScopedPermission.LEAVE_APPROVE);
        assertThat(approvals.allows(TEAM_MEMBER)).isTrue();
        assertThat(approvals.allows(SUPERVISOR)).isFalse();
        EmployeeFilter allCorrections = scope.filterFor(ScopedPermission.CORRECTIONS_APPROVE);
        assertThat(allCorrections.all()).isTrue();
        assertThat(allCorrections.allows(SUPERVISOR)).isFalse();
    }

    @Test
    void allScopeReachesEveryone() {
        signIn(UUID.randomUUID(), "timesheets.read.all");

        assertThat(scope.can(ScopedPermission.TIMESHEETS_READ, OTHER_EMPLOYEE)).isTrue();
        assertThat(scope.scopeOf(ScopedPermission.TIMESHEETS_READ)).contains(Scope.ALL);
        assertThat(scope.filterFor(ScopedPermission.TIMESHEETS_READ).allows(OTHER_EMPLOYEE)).isTrue();
    }

    @Test
    void accountWithoutEmployeeHasNoSelfOrTeamScope() {
        signIn(null, "leave.read.team", "leave.read.self", "leave.request");

        assertThat(scope.can(ScopedPermission.LEAVE_READ, TEAM_MEMBER)).isFalse();
        assertThat(scope.filterFor(ScopedPermission.LEAVE_READ).isEmpty()).isTrue();
        assertThatThrownBy(scope::currentEmployeeId).isInstanceOf(ApiException.class);
    }

    @Test
    void missingGlobalPermissionIsForbidden() {
        signIn(TEAM_MEMBER, "leave.request");

        assertThat(scope.has(GlobalPermission.LEAVE_REQUEST)).isTrue();
        assertThatThrownBy(() -> scope.require(GlobalPermission.EMPLOYEES_MANAGE)).isInstanceOf(ApiException.class);
    }

    private static void signIn(UUID employeeId, String... permissions) {
        CurrentUser user = new CurrentUser(UUID.randomUUID(), employeeId, Set.of("TEST"), Set.of(permissions));
        Jwt jwt = new Jwt("token", null, null, Map.of("alg", "HS256"), Map.of("sub", user.userId().toString()));
        SecurityContextHolder.getContext().setAuthentication(new CurrentUserAuthentication(user, jwt, Set.of()));
    }
}
