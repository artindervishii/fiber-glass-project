package com.fiberglassaa.audit;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.common.security.CurrentUser;
import com.fiberglassaa.common.security.CurrentUserAuthentication;
import com.fiberglassaa.common.web.RequestIdFilter;
import jakarta.persistence.EntityManager;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class AuditServiceTest {

    @Autowired
    AuditService audit;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    EntityManager entityManager;

    @AfterEach
    void cleanUp() {
        SecurityContextHolder.clearContext();
        MDC.remove(RequestIdFilter.MDC_KEY);
    }

    @Test
    void recordsActorRequestAndDetails() {
        UUID actor = UUID.randomUUID();
        UUID entity = UUID.randomUUID();
        UUID subject = UUID.randomUUID();
        CurrentUser user = new CurrentUser(actor, null, Set.of("HR_MANAGER"), Set.of());
        Jwt jwt = new Jwt("t", null, null, Map.of("alg", "HS256"), Map.of("sub", actor.toString()));
        SecurityContextHolder.getContext().setAuthentication(new CurrentUserAuthentication(user, jwt, Set.of()));
        MDC.put(RequestIdFilter.MDC_KEY, "req-audit-0001");

        audit.record("LEAVE_REQUEST_APPROVED", "LEAVE_REQUEST", entity, subject, Map.of("workingDays", 4));
        entityManager.flush();

        Map<String, Object> row = jdbc.queryForMap(
                "select actor_user_id, action, entity_type, subject_employee_id, request_id, details->>'workingDays' as days"
                        + " from audit_events where entity_id = ?", entity);
        assertThat(row).containsEntry("actor_user_id", actor)
                .containsEntry("action", "LEAVE_REQUEST_APPROVED")
                .containsEntry("entity_type", "LEAVE_REQUEST")
                .containsEntry("subject_employee_id", subject)
                .containsEntry("request_id", "req-audit-0001")
                .containsEntry("days", "4");
        // Stored at the right UTC moment whatever the JVM's time zone is.
        assertThat(jdbc.queryForObject("select abs(extract(epoch from (occurred_at - now()))) < 60 from audit_events"
                + " where entity_id = ?", Boolean.class, entity)).isTrue();
    }

    @Test
    void systemActionsHaveNoActor() {
        UUID entity = UUID.randomUUID();

        audit.record("SESSION_AUTO_STOPPED", "WORK_SESSION", entity, null, Map.of());
        entityManager.flush();

        assertThat(jdbc.queryForObject("select actor_user_id is null and details is null from audit_events where entity_id = ?",
                Boolean.class, entity)).isTrue();
    }
}
