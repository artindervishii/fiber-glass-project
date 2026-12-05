package com.fiberglassaa.briefings;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.identity.RolePermissionService;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class BriefingEndpointsTest {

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

    @Autowired
    RolePermissionService rolePermissions;

    String customRole;
    Account worker;
    Account colleague;
    Account outsider;
    Account supervisor;
    Account hr;
    UUID crew;
    UUID otherCrew;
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
        otherCrew = data.team(TestData.unique("Crew"), true);
        data.member(otherCrew, outsider.employeeId());
        today = LocalDate.now(ZoneId.of("Europe/Berlin"));
    }

    @Test
    void endpointsNeedATokenAndTheDashboardNeedsAPermission() throws Exception {
        mvc.perform(get("/api/v1/me/briefings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/briefings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, web(worker, "EMPLOYEE")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, web(supervisor, "SUPERVISOR"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request(List.of(crew), List.of()))))
                .andExpect(status().isForbidden());
    }

    @Test
    void recipientsReadAndConfirmWithoutEverSeeingTheAnswers() throws Exception {
        JsonNode published = publish(createDraft(request(List.of(crew, otherCrew), questions())));
        UUID id = id(published);
        assertThat(published.get("status").asString()).isEqualTo("PUBLISHED");
        assertThat(published.get("recipients").asInt()).isEqualTo(3);
        assertThat(jdbc.queryForObject("""
                select count(*) from notifications where target_id = ? and type = 'BRIEFING_ASSIGNED'
                and target_screen = 'BRIEFING'""", Integer.class, id)).isEqualTo(3);

        String app = tokens.appAccessToken(worker.userId(), worker.employeeId(), "EMPLOYEE");
        mvc.perform(get("/api/v1/me/briefings").header(HttpHeaders.AUTHORIZATION, bearer(app)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(hasItem(id.toString())));
        String detail = mvc.perform(get("/api/v1/me/briefings/{id}", id).header(HttpHeaders.AUTHORIZATION, bearer(app)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.hasQuestions").value(true))
                .andExpect(jsonPath("$.contactPerson.name").value("Site office"))
                .andExpect(jsonPath("$.questions[0].options.length()").value(3))
                .andReturn().getResponse().getContentAsString();
        assertThat(detail).doesNotContain("correctOptionId");
        JsonNode question = json.readTree(detail).get("questions").get(0);
        UUID questionId = UUID.fromString(question.get("id").asString());
        UUID wrong = UUID.fromString(question.get("options").get(0).get("id").asString());
        UUID right = UUID.fromString(question.get("options").get(1).get("id").asString());

        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id).header(HttpHeaders.AUTHORIZATION, bearer(app))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of(answer(questionId, wrong))))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("answers." + questionId))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INCORRECT"));
        assertThat(attempts(id, worker)).isEqualTo(1);

        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id).header(HttpHeaders.AUTHORIZATION, bearer(app))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("answers", List.of(answer(questionId, right))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.confirmedAt").exists());
        // Confirming again changes nothing.
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id).header(HttpHeaders.AUTHORIZATION, bearer(app))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"answers\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
        assertThat(attempts(id, worker)).isEqualTo(2);
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'BRIEFING_CONFIRMED' and entity_id = ?
                and subject_employee_id = ?""", Integer.class, id, worker.employeeId())).isEqualTo(1);

        // Managers see the answer and the confirmation.
        mvc.perform(get("/api/v1/briefings/{id}", id).header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(jsonPath("$.questions[0].correctOptionId").value(right.toString()))
                .andExpect(jsonPath("$.confirmed").value(1));
    }

    @Test
    void anyoneWhoIsNotARecipientFindsNothing() throws Exception {
        UUID id = id(publish(createDraft(request(List.of(crew), List.of()))));
        String outsiderApp = bearer(tokens.appAccessToken(outsider.userId(), outsider.employeeId(), "EMPLOYEE"));
        mvc.perform(get("/api/v1/me/briefings/{id}", id).header(HttpHeaders.AUTHORIZATION, outsiderApp))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id).header(HttpHeaders.AUTHORIZATION, outsiderApp)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/briefings").header(HttpHeaders.AUTHORIZATION, outsiderApp))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(id.toString()))));
        // A draft doesn't exist for anybody in the app.
        UUID draft = id(createDraft(request(List.of(crew), List.of())));
        mvc.perform(get("/api/v1/me/briefings/{id}", draft)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.appAccessToken(worker.userId(),
                                worker.employeeId(), "EMPLOYEE"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void aSupervisorSeesOnlyTheirTeamsConfirmations() throws Exception {
        UUID both = id(publish(createDraft(request(List.of(crew, otherCrew), List.of()))));
        UUID othersOnly = id(publish(createDraft(request(List.of(otherCrew), List.of()))));
        UUID draft = id(createDraft(request(List.of(crew), List.of())));
        String token = web(supervisor, "SUPERVISOR", "EMPLOYEE");

        mvc.perform(get("/api/v1/briefings/{id}/recipients", both).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].employee.id").value(containsInAnyOrder(
                        worker.employeeId().toString(), colleague.employeeId().toString())))
                .andExpect(jsonPath("$.totalItems").value(2));
        mvc.perform(get("/api/v1/briefings/{id}", both).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.recipients").value(2))
                .andExpect(jsonPath("$.questions").isEmpty());
        mvc.perform(get("/api/v1/briefings/{id}", othersOnly).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/briefings/{id}/recipients", othersOnly).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/briefings/{id}", draft).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/briefings").param("size", "100").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(jsonPath("$.items[*].id").value(hasItem(both.toString())))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(othersOnly.toString()))))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(draft.toString()))));
        // Supervisors read; they don't remind.
        mvc.perform(post("/api/v1/briefings/{id}/remind", both).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isForbidden());
    }

    @Test
    void theListFiltersByTitleAndOverdueOnPostgres() throws Exception {
        JsonNode upcoming = publish(createDraft(request(List.of(crew), List.of())));
        JsonNode overdue = publish(createDraft(request(List.of(crew), List.of())));
        jdbc.update("update briefings set due_on = ? where id = ?", today.minusDays(2), id(overdue));
        String manager = web(hr, "HR_MANAGER", "EMPLOYEE");

        mvc.perform(get("/api/v1/briefings").param("q", upcoming.get("title").asString())
                        .header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(id(upcoming).toString())));
        mvc.perform(get("/api/v1/briefings").param("overdueOnly", "true").param("q", overdue.get("title").asString())
                        .header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(id(overdue).toString())));
        mvc.perform(get("/api/v1/briefings").param("overdueOnly", "true").param("q", upcoming.get("title").asString())
                        .header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void theLifecycleKeepsPublishedContentFixed() throws Exception {
        String token = web(hr, "HR_MANAGER");
        JsonNode draft = createDraft(request(List.of(crew), List.of()));
        UUID id = id(draft);
        Map<String, Object> edit = request(List.of(crew), List.of());
        edit.put("title", "Edited");
        edit.put("version", draft.get("version").asLong());
        mvc.perform(put("/api/v1/briefings/{id}", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(edit)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Edited"));
        JsonNode published = publish(json.readTree(mvc.perform(get("/api/v1/briefings/{id}", id)
                .header(HttpHeaders.AUTHORIZATION, token)).andReturn().getResponse().getContentAsString()));
        edit.put("version", published.get("version").asLong());
        mvc.perform(put("/api/v1/briefings/{id}", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(edit)))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/v1/briefings/{id}/publish", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isConflict());

        // Due date: not in the past; a stale version is refused.
        mvc.perform(put("/api/v1/briefings/{id}/due-date", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "dueOn", today.minusDays(1).toString(), "version", published.get("version").asLong()))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("dueOn"));
        mvc.perform(put("/api/v1/briefings/{id}/due-date", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "dueOn", today.plusDays(30).toString(), "version", published.get("version").asLong()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dueOn").value(today.plusDays(30).toString()));

        // Reminders: at most once an hour.
        mvc.perform(post("/api/v1/briefings/{id}/remind", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notified").value(2));
        mvc.perform(post("/api/v1/briefings/{id}/remind", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("select count(*) from notifications where target_id = ? and type = 'BRIEFING_REMINDER'",
                Integer.class, id)).isEqualTo(2);

        // People who join later are added and notified; inactive people are refused.
        Account newcomer = data.account("EMPLOYEE");
        Account former = data.account(false, "EMPLOYEE");
        mvc.perform(post("/api/v1/briefings/{id}/recipients", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "employeeIds", List.of(former.employeeId())))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("employeeIds"));
        mvc.perform(post("/api/v1/briefings/{id}/recipients", id).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "employeeIds", List.of(newcomer.employeeId(), worker.employeeId())))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recipients").value(3));
        assertThat(jdbc.queryForObject("select count(*) from notifications where target_id = ? and employee_id = ?",
                Integer.class, id, newcomer.employeeId())).isEqualTo(1);

        // A copy is a new draft; the archived original can't be confirmed any more.
        mvc.perform(post("/api/v1/briefings/{id}/duplicate", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.title").value("Edited"))
                .andExpect(jsonPath("$.recipients").value(0));
        mvc.perform(post("/api/v1/briefings/{id}/archive", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARCHIVED"))
                .andExpect(jsonPath("$.overdue").value(0));
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.appAccessToken(worker.userId(),
                                worker.employeeId(), "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isConflict());
    }

    @Test
    void aDraftArchivedUnpublishedStaysWithTheManagers() throws Exception {
        String manager = web(hr, "HR_MANAGER");
        UUID draft = id(createDraft(request(List.of(crew), List.of())));
        UUID published = id(publish(createDraft(request(List.of(crew), List.of()))));
        for (UUID id : List.of(draft, published)) {
            mvc.perform(post("/api/v1/briefings/{id}/archive", id).header(HttpHeaders.AUTHORIZATION, manager))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("ARCHIVED"));
        }
        mvc.perform(post("/api/v1/briefings/{id}/archive", draft).header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publishedAt").doesNotExist());
        mvc.perform(post("/api/v1/briefings/{id}/publish", draft).header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/v1/briefings").param("status", "ARCHIVED").param("size", "100")
                        .header(HttpHeaders.AUTHORIZATION, manager))
                .andExpect(jsonPath("$.items[*].id").value(hasItem(draft.toString())));

        // Readers with team or company-wide scope see the archived round that was published, never the draft.
        String readAll = readAllRole();
        for (String reader : List.of(web(supervisor, "SUPERVISOR"), web(colleague, readAll))) {
            mvc.perform(get("/api/v1/briefings").param("status", "ARCHIVED").param("size", "100")
                            .header(HttpHeaders.AUTHORIZATION, reader))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items[*].id").value(hasItem(published.toString())))
                    .andExpect(jsonPath("$.items[*].id").value(not(hasItem(draft.toString()))));
            mvc.perform(get("/api/v1/briefings/{id}", draft).header(HttpHeaders.AUTHORIZATION, reader))
                    .andExpect(status().isNotFound());
            mvc.perform(get("/api/v1/briefings/{id}", published).header(HttpHeaders.AUTHORIZATION, reader))
                    .andExpect(status().isOk());
        }
        String app = bearer(tokens.appAccessToken(worker.userId(), worker.employeeId(), "EMPLOYEE"));
        mvc.perform(get("/api/v1/me/briefings/{id}", draft).header(HttpHeaders.AUTHORIZATION, app))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/briefings").header(HttpHeaders.AUTHORIZATION, app))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(draft.toString()))));
    }

    @Test
    void publishingNeedsSomebodyAndAValidQuestion() throws Exception {
        String token = web(hr, "HR_MANAGER");
        UUID emptyTeam = data.team(TestData.unique("Empty"), true);
        UUID id = id(createDraft(request(List.of(emptyTeam), List.of())));
        mvc.perform(post("/api/v1/briefings/{id}/publish", id).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("audience"));

        Map<String, Object> noAnswer = request(List.of(crew), List.of(Map.of("text", "Which?",
                "options", List.of(Map.of("text", "A"), Map.of("text", "B")))));
        mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(noAnswer)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("questions[0].correctOptionId"));
        Map<String, Object> oneOption = request(List.of(crew), List.of(Map.of("text", "Which?",
                "options", List.of(Map.of("text", "A")), "correctOptionIndex", 0)));
        mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(oneOption)))
                .andExpect(status().isBadRequest());
        Map<String, Object> noContact = request(List.of(crew), List.of());
        noContact.put("contactPerson", Map.of("phone", "+49 341 1"));
        mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(noContact)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("contactPerson"));
    }

    @Test
    void theAttachmentIsAPdfOnlyRecipientsAndReadersOpen() throws Exception {
        String token = web(hr, "HR_MANAGER");
        mvc.perform(multipart("/api/v1/briefings/attachments")
                        .file(new MockMultipartFile("file", "x.pdf", "application/pdf",
                                new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}))
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TYPE_NOT_ALLOWED"));
        String upload = mvc.perform(multipart("/api/v1/briefings/attachments")
                        .file(new MockMultipartFile("file", "Unterweisung.pdf", "application/pdf", PDF))
                        .header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fileName").value("Unterweisung.pdf"))
                .andExpect(jsonPath("$.sizeBytes").value(PDF.length))
                .andReturn().getResponse().getContentAsString();
        String attachmentId = json.readTree(upload).get("documentId").asString();
        assertThat(jdbc.queryForObject("select storage_key from briefing_attachments where id = ?", String.class,
                UUID.fromString(attachmentId))).startsWith("briefings/");

        Map<String, Object> request = request(List.of(crew), List.of());
        request.put("attachmentDocumentId", attachmentId);
        UUID id = id(publish(createDraft(request)));

        mvc.perform(get("/api/v1/me/briefings/{id}/attachment", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.appAccessToken(worker.userId(),
                                worker.employeeId(), "EMPLOYEE"))))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andExpect(content().bytes(PDF));
        mvc.perform(get("/api/v1/me/briefings/{id}/attachment", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.appAccessToken(outsider.userId(),
                                outsider.employeeId(), "EMPLOYEE"))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/briefings/{id}/attachment", id)
                        .header(HttpHeaders.AUTHORIZATION, web(supervisor, "SUPERVISOR")))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'BRIEFING_ATTACHMENT_VIEWED' and entity_id = ?""",
                Integer.class, id)).isEqualTo(2);

        Map<String, Object> unknown = request(List.of(crew), List.of());
        unknown.put("attachmentDocumentId", UUID.randomUUID());
        mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(unknown)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("attachmentDocumentId"));
    }

    @Test
    void theAppListsPendingBriefingsFirst() throws Exception {
        Map<String, Object> later = request(List.of(crew), List.of());
        later.put("dueOn", today.plusDays(20).toString());
        UUID dueLater = id(publish(createDraft(later)));
        UUID dueSoon = id(publish(createDraft(request(List.of(crew), List.of()))));
        UUID confirmed = id(publish(createDraft(request(List.of(crew), List.of()))));
        String app = bearer(tokens.appAccessToken(colleague.userId(), colleague.employeeId(), "EMPLOYEE"));
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", confirmed).header(HttpHeaders.AUTHORIZATION, app)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/me/briefings").header(HttpHeaders.AUTHORIZATION, app))
                .andExpect(jsonPath("$.items[*].id").value(contains(dueSoon.toString(), dueLater.toString(),
                        confirmed.toString())));
        mvc.perform(get("/api/v1/me/briefings").param("status", "CONFIRMED").header(HttpHeaders.AUTHORIZATION, app))
                .andExpect(jsonPath("$.items[*].id").value(contains(confirmed.toString())));
    }

    @Test
    void theProofListsTheRecipientsInTheCallersScopeAndIsAudited() throws Exception {
        UUID id = id(publish(createDraft(request(List.of(crew, otherCrew), List.of()))));
        mvc.perform(post("/api/v1/me/briefings/{id}/confirm", id)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.appAccessToken(worker.userId(),
                                worker.employeeId(), "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"answers\":[]}"))
                .andExpect(status().isOk());

        String csv = mvc.perform(get("/api/v1/briefings/{id}/proof", id).param("format", "CSV")
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        String[] lines = csv.replace("﻿", "").split("\r\n");
        assertThat(lines[0]).isEqualTo("employeeNumber;employeeName;team;status;confirmedAt;timeZone;attempts");
        assertThat(lines).hasSize(4);
        String workerLine = java.util.Arrays.stream(lines).filter(line -> line.startsWith(worker.employeeNumber()))
                .findFirst().orElseThrow();
        assertThat(workerLine).contains(";CONFIRMED;" + today).contains(";Europe/Berlin;1");
        assertThat(lines).anySatisfy(line -> assertThat(line).startsWith(outsider.employeeNumber())
                .contains(";PENDING;;Europe/Berlin;0"));

        // A team reader's proof covers their team only.
        String team = mvc.perform(get("/api/v1/briefings/{id}/proof", id).param("format", "CSV")
                        .header(HttpHeaders.AUTHORIZATION, web(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(team.split("\r\n")).hasSize(3).noneMatch(line -> line.startsWith(outsider.employeeNumber()));

        byte[] pdf = mvc.perform(get("/api/v1/briefings/{id}/proof", id)
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn().getResponse().getContentAsByteArray();
        try (org.apache.pdfbox.pdmodel.PDDocument document = org.apache.pdfbox.Loader.loadPDF(pdf)) {
            String text = new org.apache.pdfbox.text.PDFTextStripper().getText(document);
            assertThat(text).contains("Proof of instruction").contains("Site office").contains("+49 341 5550100")
                    .contains(today.plusDays(10).toString()).contains(worker.employeeNumber())
                    .contains("Confirmed").contains("Pending").doesNotContain("CONFIRMED").doesNotContain("PENDING");
        }
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'BRIEFING_PROOF_EXPORTED' and entity_id = ?""",
                Integer.class, id)).isEqualTo(3);

        mvc.perform(get("/api/v1/briefings/{id}/proof", id).param("format", "XLSX")
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/briefings/{id}/proof", id).header(HttpHeaders.AUTHORIZATION, web(worker, "EMPLOYEE")))
                .andExpect(status().isForbidden());
        UUID draft = id(createDraft(request(List.of(crew), List.of())));
        mvc.perform(get("/api/v1/briefings/{id}/proof", draft).header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isConflict());
    }

    private JsonNode createDraft(Map<String, Object> request) throws Exception {
        String response = mvc.perform(post("/api/v1/briefings").header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response);
    }

    private JsonNode publish(JsonNode draft) throws Exception {
        String response = mvc.perform(post("/api/v1/briefings/{id}/publish", id(draft))
                        .header(HttpHeaders.AUTHORIZATION, web(hr, "HR_MANAGER")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response);
    }

    private Map<String, Object> request(List<UUID> teams, List<Map<String, Object>> questions) {
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("title", TestData.unique("Safety instruction"));
        request.put("content", "Read this.\n\n- Wear your helmet.\n- Secure the trench.");
        request.put("contactPerson", Map.of("name", "Site office", "phone", "+49 341 5550100"));
        request.put("audience", Map.of("type", "TEAMS", "teamIds", teams));
        request.put("dueOn", today.plusDays(10).toString());
        request.put("repeatEveryMonths", 12);
        request.put("questions", questions);
        return request;
    }

    private static List<Map<String, Object>> questions() {
        return List.of(Map.of("text", "A cable duct is damaged. What do you do first?",
                "options", List.of(Map.of("text", "Carry on"), Map.of("text", "Stop and secure the area"),
                        Map.of("text", "Tape it")),
                "correctOptionIndex", 1));
    }

    private static Map<String, Object> answer(UUID questionId, UUID optionId) {
        return Map.of("questionId", questionId, "optionId", optionId);
    }

    private int attempts(UUID briefingId, Account account) {
        return jdbc.queryForObject("select attempts from briefing_recipients where briefing_id = ? and employee_id = ?",
                Integer.class, briefingId, account.employeeId());
    }

    private static UUID id(JsonNode node) {
        return UUID.fromString(node.get("id").asString());
    }

    private String web(Account account, String... roles) {
        return bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }

    /** A custom role that reads every briefing without managing them (removed after the test). */
    private String readAllRole() {
        String code = TestData.unique("BRIEFING_READER").toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_]", "_");
        jdbc.update("insert into roles (code, name) values (?, ?)", code, code);
        jdbc.update("""
                insert into role_permissions (role_id, permission_id)
                select r.id, p.id from roles r, permissions p where r.code = ? and p.code = 'briefings.read.all'""",
                code);
        rolePermissions.reload();
        customRole = code;
        return code;
    }

    @AfterEach
    void removeCustomRole() {
        if (customRole != null) {
            jdbc.update("delete from role_permissions where role_id = (select id from roles where code = ?)",
                    customRole);
            jdbc.update("delete from roles where code = ?", customRole);
            rolePermissions.reload();
        }
    }
}
