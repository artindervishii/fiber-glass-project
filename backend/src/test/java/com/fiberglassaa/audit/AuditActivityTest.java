package com.fiberglassaa.audit;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** GET /audit-events/{id} and GET /employees/{id}/activity: actor names, scope, medical entries and details. */
@IntegrationTest
class AuditActivityTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    Account worker;
    Account supervisor;
    Account hr;
    Account admin;
    Account outsider;
    String itEmail;
    UUID updated;
    UUID viewed;
    UUID approved;

    @BeforeEach
    void setUp() {
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        admin = data.account("ADMIN");
        outsider = data.account("EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        itEmail = TestData.unique("it").toLowerCase() + "@example.test";
        UUID itAdmin = data.userWithoutEmployee(itEmail, "ADMIN");

        updated = audit("2026-11-20T08:00:00Z", itAdmin, "EMPLOYEE_UPDATED", "EMPLOYEE", worker.employeeId(),
                "{\"changed\": [\"jobTitle\"]}");
        viewed = audit("2026-11-21T08:00:00Z", hr.userId(), "DOCUMENT_VIEWED", "DOCUMENT", worker.employeeId(),
                "{\"category\": \"MEDICAL_CERTIFICATE\", \"access\": \"REVIEWER\"}");
        approved = audit("2026-11-22T08:00:00Z", supervisor.userId(), "LEAVE_REQUEST_APPROVED", "LEAVE_REQUEST",
                worker.employeeId(), null);
        audit("2026-11-22T09:00:00Z", null, "EMPLOYEE_UPDATED", "EMPLOYEE", outsider.employeeId(), null);
    }

    @Test
    void anEntryNamesItsActorByEmployeeNameOrAccountEmail() throws Exception {
        as(admin, "/api/v1/audit-events/{id}", updated)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.actorName").value(itEmail))
                .andExpect(jsonPath("$.action").value("EMPLOYEE_UPDATED"))
                .andExpect(jsonPath("$.subject.id").value(worker.employeeId().toString()))
                .andExpect(jsonPath("$.subject.employeeNumber").value(worker.employeeNumber()))
                .andExpect(jsonPath("$.details.changed[0]").value("jobTitle"));
        as(admin, "/api/v1/audit-events/{id}", approved)
                .andExpect(jsonPath("$.actorName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.details").doesNotExist());
        as(admin, "/api/v1/audit-events?subjectEmployeeId={id}&entityType=EMPLOYEE", worker.employeeId())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].actorName").value(itEmail));

        as(admin, "/api/v1/audit-events/{id}", UUID.randomUUID()).andExpect(status().isNotFound());
        as(supervisor, "/api/v1/audit-events/{id}", approved).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/audit-events/{id}", approved)).andExpect(status().isUnauthorized());
    }

    @Test
    void theActivityFeedShowsDocumentEntriesOnlyToMedicalReadersAndDetailsOnlyToAuditReaders() throws Exception {
        String feed = "/api/v1/employees/{id}/activity";
        as(hr, feed, worker.employeeId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items[0].id").value(approved.toString()))
                .andExpect(jsonPath("$.items[0].actorName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.items[1].id").value(viewed.toString()))
                .andExpect(jsonPath("$.items[1].details.access").value("REVIEWER"))
                .andExpect(jsonPath("$.items[2].id").value(updated.toString()))
                .andExpect(jsonPath("$.items[2].actorName").value(itEmail));
        as(admin, feed, worker.employeeId())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[1].details.changed[0]").value("jobTitle"));
        as(supervisor, feed, worker.employeeId())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].actorName").value("Test " + supervisor.employeeNumber()))
                .andExpect(jsonPath("$.items[1].details").doesNotExist());
        as(worker, feed, worker.employeeId())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[*].action").value(not(hasItem("DOCUMENT_VIEWED"))));
        as(hr, feed + "?from=2026-11-21T00:00:00Z&to=2026-11-22T00:00:00Z", worker.employeeId())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(viewed.toString()));

        as(outsider, feed, worker.employeeId()).andExpect(status().isForbidden());
        as(supervisor, feed, outsider.employeeId()).andExpect(status().isForbidden());
        as(hr, feed, UUID.randomUUID()).andExpect(status().isNotFound());
        mvc.perform(get(feed, worker.employeeId())).andExpect(status().isUnauthorized());
    }

    private UUID audit(String at, @Nullable UUID actor, String action, String entityType, UUID subject,
                       @Nullable String details) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into audit_events (id, occurred_at, actor_user_id, action, entity_type, entity_id,
                    subject_employee_id, details)
                values (?, ?, ?, ?, ?, ?, ?, cast(? as jsonb))""",
                id, Timestamp.from(Instant.parse(at)), actor, action, entityType, UUID.randomUUID(), subject, details);
        return id;
    }

    private ResultActions as(Account account, String url, Object... vars) throws Exception {
        String[] roles = account == supervisor ? new String[] {"SUPERVISOR", "EMPLOYEE"}
                : account == hr ? new String[] {"HR_MANAGER", "EMPLOYEE"}
                : account == admin ? new String[] {"ADMIN"}
                : new String[] {"EMPLOYEE"};
        return mvc.perform(get(url, vars).header(HttpHeaders.AUTHORIZATION,
                TestTokens.bearer(tokens.accessToken(account.userId(), account.employeeId(), roles))));
    }
}
