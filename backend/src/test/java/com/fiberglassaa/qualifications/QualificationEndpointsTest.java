package com.fiberglassaa.qualifications;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class QualificationEndpointsTest {

    private static final byte[] PDF = "%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper json;

    Account worker;
    Account colleague;
    Account outsider;
    Account supervisor;
    Account hr;
    UUID crew;
    LocalDate today;

    @BeforeEach
    void people() {
        worker = data.account("EMPLOYEE");
        colleague = data.account("EMPLOYEE");
        outsider = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        crew = data.team(TestData.unique("Crew"), true);
        data.member(crew, worker.employeeId());
        data.member(crew, colleague.employeeId());
        data.supervisor(crew, supervisor.employeeId());
        UUID otherCrew = data.team(TestData.unique("Crew"), true);
        data.member(otherCrew, outsider.employeeId());
        today = LocalDate.now(ZoneId.of("Europe/Berlin"));
    }

    @Test
    void everyEndpointNeedsAToken() throws Exception {
        mvc.perform(get("/api/v1/me/qualifications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/qualifications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/qualification-types")).andExpect(status().isUnauthorized());
    }

    @Test
    void theAppShowsTheEmployeesOwnRecordsProblemsFirst() throws Exception {
        UUID type = type(TestData.unique("First aid"), 30);
        UUID valid = record(worker, type, today.minusYears(1), today.plusYears(1)).id();
        UUID expired = record(worker, type, today.minusYears(2), today.minusDays(3)).id();
        UUID soon = record(worker, type, today.minusYears(2), today.plusDays(10)).id();
        UUID forever = record(worker, type, today.minusYears(3), null).id();
        record(colleague, type, today, today.plusDays(5));

        String app = tokens.appAccessToken(worker.userId(), worker.employeeId(), "EMPLOYEE");
        mvc.perform(get("/api/v1/me/qualifications").header(HttpHeaders.AUTHORIZATION, bearer(app)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(expired.toString(), soon.toString(),
                        valid.toString(), forever.toString())))
                .andExpect(jsonPath("$.items[0].status").value("EXPIRED"))
                .andExpect(jsonPath("$.items[0].daysUntilExpiry").value(-3))
                .andExpect(jsonPath("$.items[1].status").value("EXPIRING_SOON"))
                .andExpect(jsonPath("$.items[3].status").value("VALID"))
                .andExpect(jsonPath("$.items[3].expiresOn").doesNotExist())
                .andExpect(jsonPath("$.items[3].daysUntilExpiry").doesNotExist());
        // The app's token reaches /me only.
        mvc.perform(get("/api/v1/qualifications").header(HttpHeaders.AUTHORIZATION, bearer(app)))
                .andExpect(status().isForbidden());
        // An employee without team or all scope gets no dashboard list either.
        mvc.perform(get("/api/v1/qualifications").header(HttpHeaders.AUTHORIZATION, web(worker, "EMPLOYEE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void aSupervisorSeesOnlyTheirTeamsQualifications() throws Exception {
        UUID type = type(TestData.unique("Splicing"), 30);
        UUID ownTeam = record(worker, type, today.minusYears(1), today.plusDays(5)).id();
        UUID otherTeam = record(outsider, type, today.minusYears(1), today.plusDays(5)).id();
        String token = web(supervisor, "SUPERVISOR", "EMPLOYEE");

        mvc.perform(get("/api/v1/qualifications").param("typeId", type.toString())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(ownTeam.toString())))
                .andExpect(jsonPath("$.totalItems").value(1));
        mvc.perform(get("/api/v1/qualifications").param("employeeId", outsider.employeeId().toString())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/v1/employees/{id}/qualifications", outsider.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/employees/{id}/qualifications", worker.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(ownTeam.toString())));
        mvc.perform(get("/api/v1/employees/{id}/qualifications", UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNotFound());
        // Supervisors read but don't manage: nobody's records change, and others' records stay hidden.
        mvc.perform(post("/api/v1/employees/{id}/qualifications", worker.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body(type, today, null, null, null))))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/v1/qualifications/{id}", otherTeam).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/qualifications/{id}", ownTeam).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isForbidden());
        // The summary counts the team only.
        mvc.perform(get("/api/v1/qualifications/summary").param("teamId", crew.toString())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.expiringSoon").value(1))
                .andExpect(jsonPath("$.employeesWithIssues").value(1));
    }

    @Test
    void hrManagesRecordsWithTheEmployeesCertificate() throws Exception {
        UUID type = type(TestData.unique("Working at heights"), 30);
        String token = web(hr, "HR_MANAGER", "EMPLOYEE");
        UUID certificate = upload(worker.employeeId(), "QUALIFICATION");
        UUID medical = upload(worker.employeeId(), "MEDICAL_CERTIFICATE");
        UUID foreign = upload(colleague.employeeId(), "QUALIFICATION");

        expectInvalid(post("/api/v1/employees/{id}/qualifications", worker.employeeId()), token,
                body(type, today, today.plusYears(1), medical, null), "documentId");
        expectInvalid(post("/api/v1/employees/{id}/qualifications", worker.employeeId()), token,
                body(type, today, today.plusYears(1), foreign, null), "documentId");
        expectInvalid(post("/api/v1/employees/{id}/qualifications", worker.employeeId()), token,
                body(type, today, today.minusDays(1), null, null), "expiresOn");
        expectInvalid(post("/api/v1/employees/{id}/qualifications", worker.employeeId()), token,
                body(UUID.randomUUID(), today, null, null, null), "typeId");

        String created = mvc.perform(post("/api/v1/employees/{id}/qualifications", worker.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body(type, today, today.plusDays(400), certificate, null))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("VALID"))
                .andExpect(jsonPath("$.documentId").value(certificate.toString()))
                .andExpect(jsonPath("$.employee.id").value(worker.employeeId().toString()))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(json.readTree(created).get("id").asString());
        long version = json.readTree(created).get("version").asLong();

        expectInvalid(put("/api/v1/qualifications/{id}", id), token, body(type, today, today.plusDays(10), null, null),
                "version");
        mvc.perform(put("/api/v1/qualifications/{id}", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body(type, today, today.plusDays(10), null, version + 1))))
                .andExpect(status().isConflict());
        mvc.perform(put("/api/v1/qualifications/{id}", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body(type, today, today.plusDays(10), null, version))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRING_SOON"))
                .andExpect(jsonPath("$.daysUntilExpiry").value(10))
                .andExpect(jsonPath("$.documentId").doesNotExist());

        // A type with records can't be deleted.
        mvc.perform(delete("/api/v1/qualification-types/{id}", type).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/qualifications/{id}", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/qualification-types/{id}", type).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNoContent());
        assertThat(jdbc.queryForList("select action from audit_events where entity_id = ? order by occurred_at",
                String.class, id)).containsExactly("QUALIFICATION_CREATED", "QUALIFICATION_UPDATED",
                "QUALIFICATION_DELETED");
    }

    @Test
    void typeNamesAreUniqueIgnoringCase() throws Exception {
        String name = TestData.unique("Excavator");
        String token = web(hr, "HR_MANAGER");
        type(name, 30);
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("name", name.toUpperCase());
        mvc.perform(post("/api/v1/qualification-types").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isConflict());
        request.put("name", "");
        mvc.perform(post("/api/v1/qualification-types").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
        request.put("name", TestData.unique("Licence"));
        request.put("reminderDays", 400);
        mvc.perform(post("/api/v1/qualification-types").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("reminderDays"));
        // Employees don't see the catalogue in the dashboard; supervisors do.
        mvc.perform(get("/api/v1/qualification-types").header(HttpHeaders.AUTHORIZATION, web(worker, "EMPLOYEE")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/qualification-types")
                        .header(HttpHeaders.AUTHORIZATION, web(supervisor, "SUPERVISOR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name").value(hasItem(name)));
    }

    @Test
    void theMatrixShowsTheCurrentRecordPerTypeAndTheStatusFilterWorks() throws Exception {
        UUID splicing = type(TestData.unique("Splicing"), 30);
        UUID unused = type(TestData.unique("Crane"), 30);
        record(worker, splicing, today.minusYears(3), today.minusYears(1));
        UUID renewed = record(worker, splicing, today.minusYears(1), today.plusYears(1)).id();
        String token = web(supervisor, "SUPERVISOR");

        mvc.perform(get("/api/v1/qualifications/matrix").param("teamId", crew.toString())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.types[*].id").value(hasItem(splicing.toString())))
                .andExpect(jsonPath("$.types[*].id").value(not(hasItem(unused.toString()))))
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[?(@.employee.id == '%s')].cells[*].qualificationId"
                        .formatted(worker.employeeId())).value(contains(renewed.toString())))
                .andExpect(jsonPath("$.items[?(@.employee.id == '%s')].cells[*]"
                        .formatted(colleague.employeeId())).value(hasSize(0)));
        mvc.perform(get("/api/v1/qualifications/matrix").param("teamId", crew.toString()).param("allTypes", "true")
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.types[*].id").value(hasItem(unused.toString())));
        // The old record is still listed as expired; the summary counts only the current one.
        mvc.perform(get("/api/v1/qualifications").param("typeId", splicing.toString()).param("status", "EXPIRED")
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.totalItems").value(1));
        mvc.perform(get("/api/v1/qualifications/summary").param("teamId", crew.toString())
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.expired").value(0))
                .andExpect(jsonPath("$.valid").value(1));
        mvc.perform(get("/api/v1/qualifications").param("sort", "salary").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void theExportHasTheListsRowsAndIsAudited() throws Exception {
        UUID type = type(TestData.unique("Export check"), 30);
        record(worker, type, today.minusYears(1), today.plusDays(5));
        record(colleague, type, today.minusYears(1), today.plusYears(1));
        record(outsider, type, today.minusYears(2), today.minusDays(2));
        String token = web(hr, "HR_MANAGER", "EMPLOYEE");

        String csv = mvc.perform(get("/api/v1/qualifications/export").param("typeId", type.toString())
                        .param("teamId", crew.toString()).param("sort", "expiresOn,desc")
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, startsWith("text/csv")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, startsWith("attachment")))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String[] lines = csv.replace("﻿", "").split("\r\n");
        assertThat(lines[0]).isEqualTo("employeeNumber;employeeName;team;qualification;issuedOn;expiresOn;status;"
                + "daysUntilExpiry;certificateNumber;issuer;certificateAttached");
        assertThat(lines).hasSize(3);
        // Newest expiry first, as asked; the outsider is in another team.
        assertThat(lines[1]).startsWith(colleague.employeeNumber() + ";").contains(";VALID;");
        assertThat(lines[2]).startsWith(worker.employeeNumber() + ";").contains(";EXPIRING_SOON;5;")
                .endsWith(";false");

        byte[] xlsx = mvc.perform(get("/api/v1/qualifications/export").param("typeId", type.toString())
                        .param("format", "XLSX").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE,
                        startsWith("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(xlsx, 0, 2, StandardCharsets.US_ASCII)).isEqualTo("PK");
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'QUALIFICATIONS_EXPORTED' and actor_user_id = ?""",
                Integer.class, hr.userId())).isEqualTo(2);

        mvc.perform(get("/api/v1/qualifications/export").param("format", "PDF")
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("format"));
        mvc.perform(get("/api/v1/qualifications/export").param("sort", "salary")
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isBadRequest());
        // Team readers have the list, not the export.
        mvc.perform(get("/api/v1/qualifications/export").header(HttpHeaders.AUTHORIZATION,
                        web(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(status().isForbidden());
    }

    private record Created(UUID id) {
    }

    private Created record(Account employee, UUID typeId, LocalDate issuedOn, LocalDate expiresOn) throws Exception {
        String response = mvc.perform(post("/api/v1/employees/{id}/qualifications", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER", "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body(typeId, issuedOn, expiresOn, null, null))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return new Created(UUID.fromString(json.readTree(response).get("id").asString()));
    }

    private UUID type(String name, int reminderDays) throws Exception {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("name", name);
        request.put("reminderDays", reminderDays);
        String response = mvc.perform(post("/api/v1/qualification-types")
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.inUse").value(false))
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(response).get("id").asString());
    }

    private UUID upload(UUID employeeId, String category) throws Exception {
        String response = mvc.perform(multipart("/api/v1/employees/{id}/documents", employeeId)
                        .file(new MockMultipartFile("file", "certificate.pdf", "application/pdf", PDF))
                        .param("category", category)
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(response).get("id").asString());
    }

    private void expectInvalid(MockHttpServletRequestBuilder request,
                               String token, Map<String, Object> body, String field) throws Exception {
        ResultActions result = mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field));
    }

    private static Map<String, Object> body(UUID typeId, LocalDate issuedOn, LocalDate expiresOn, UUID documentId,
                                            Long version) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("typeId", typeId);
        body.put("issuedOn", issuedOn.toString());
        if (expiresOn != null) {
            body.put("expiresOn", expiresOn.toString());
        }
        if (documentId != null) {
            body.put("documentId", documentId);
        }
        if (version != null) {
            body.put("version", version);
        }
        return body;
    }

    private String web(Account account, String... roles) {
        return bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }
}
