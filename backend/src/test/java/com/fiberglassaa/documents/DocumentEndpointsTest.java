package com.fiberglassaa.documents;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

@IntegrationTest
class DocumentEndpointsTest {

    private static final byte[] PDF = "%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
            .getBytes(StandardCharsets.US_ASCII);
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F',
            0, 1, 1, 0, 0, 1, 0, 1, 0, 0, (byte) 0xFF, (byte) 0xD9};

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

    @Value("${app.documents.storage-path}")
    String storagePath;

    Account owner;
    Account colleague;
    Account supervisor;
    Account hr;
    Account admin;

    @BeforeEach
    void people() {
        owner = data.account("EMPLOYEE");
        colleague = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        hr = data.account("HR_MANAGER");
        admin = data.account("ADMIN");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, owner.employeeId());
        data.member(team, colleague.employeeId());
        data.supervisor(team, supervisor.employeeId());
    }

    @Test
    void uploadStoresTheFileUnderARandomNameWithItsChecksum() throws Exception {
        String id = id(upload(owner, new MockMultipartFile("file", "../../scans/cert\"ificate.pdf", "application/pdf", PDF),
                "MEDICAL_CERTIFICATE")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fileName").value("certificate.pdf"))
                .andExpect(jsonPath("$.contentType").value("application/pdf"))
                .andExpect(jsonPath("$.sizeBytes").value(PDF.length))
                .andExpect(jsonPath("$.category").value("MEDICAL_CERTIFICATE"))
                .andExpect(jsonPath("$.uploadedAt").exists()));

        Map<String, Object> row = jdbc.queryForMap("select * from documents where id = ?", UUID.fromString(id));
        assertThat(row.get("owner_employee_id")).isEqualTo(owner.employeeId());
        assertThat(row.get("sha256")).isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(PDF)));
        String key = (String) row.get("storage_key");
        assertThat(key).doesNotContain("certificate");
        Path file = Path.of(storagePath).toAbsolutePath().normalize().resolve(key);
        assertThat(Files.readAllBytes(file)).isEqualTo(PDF);
        assertThat(jdbc.queryForObject("select count(*) from audit_events where action = 'DOCUMENT_UPLOADED' and entity_id = ?",
                Integer.class, UUID.fromString(id))).isEqualTo(1);
    }

    @Test
    void theTypeComesFromTheContentNotFromTheClient() throws Exception {
        upload(owner, new MockMultipartFile("file", "photo.jpg", "application/octet-stream", JPEG), "OTHER")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.contentType").value("image/jpeg"));
        // HTML disguised as a PDF.
        upload(owner, new MockMultipartFile("file", "certificate.pdf", "application/pdf",
                "<html><script>alert(1)</script></html>".getBytes(StandardCharsets.US_ASCII)), "MEDICAL_CERTIFICATE")
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TYPE_NOT_ALLOWED"));
        // A Windows executable disguised as a PNG.
        upload(owner, new MockMultipartFile("file", "scan.png", "image/png",
                new byte[] {'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, (byte) 0xFF, (byte) 0xFF}), "OTHER")
                .andExpect(jsonPath("$.code").value("DOCUMENT_TYPE_NOT_ALLOWED"));
        // A real PDF declared as HTML is refused as well.
        upload(owner, new MockMultipartFile("file", "x.html", "text/html", PDF), "OTHER")
                .andExpect(jsonPath("$.code").value("DOCUMENT_TYPE_NOT_ALLOWED"));
        assertThat(jdbc.queryForObject("select count(*) from documents where owner_employee_id = ?", Integer.class,
                owner.employeeId())).isEqualTo(1);
    }

    @Test
    void sizeLimitComesFromThePolicy() throws Exception {
        int limit = jdbc.queryForObject("select sick_certificate_max_bytes from company_settings", Integer.class);
        byte[] tooLarge = Arrays.copyOf(PDF, limit + 1);

        upload(owner, new MockMultipartFile("file", "big.pdf", "application/pdf", tooLarge), "MEDICAL_CERTIFICATE")
                .andExpect(status().isContentTooLarge())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TOO_LARGE"));
        upload(owner, new MockMultipartFile("file", "exact.pdf", "application/pdf", Arrays.copyOf(PDF, limit)),
                "MEDICAL_CERTIFICATE")
                .andExpect(status().isCreated());
        upload(owner, new MockMultipartFile("file", "empty.pdf", "application/pdf", new byte[0]), "OTHER")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("file"));
        mvc.perform(multipart("/api/v1/me/documents").file(new MockMultipartFile("file", "a.pdf", "application/pdf", PDF))
                        .header(HttpHeaders.AUTHORIZATION, token(owner, "EMPLOYEE")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"));
    }

    @Test
    void onlyTheOwnerAndPermittedHrCanOpenADocument() throws Exception {
        String id = id(upload(owner, new MockMultipartFile("file", "Krankmeldung ärztlich.pdf", "application/pdf", PDF),
                "MEDICAL_CERTIFICATE"));

        download(id, token(owner, "EMPLOYEE"))
                .andExpect(status().isOk())
                .andExpect(content().bytes(PDF))
                .andExpect(content().contentType("application/pdf"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("attachment")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        containsString("filename*=UTF-8''Krankmeldung%20%C3%A4rztlich.pdf")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        download(id, token(hr, "HR_MANAGER")).andExpect(status().isOk()).andExpect(content().bytes(PDF));

        // Everyone else gets 404, as if the document didn't exist.
        download(id, token(colleague, "EMPLOYEE")).andExpect(status().isNotFound());
        download(id, token(supervisor, "SUPERVISOR", "EMPLOYEE")).andExpect(status().isNotFound());
        download(id, token(admin, "ADMIN")).andExpect(status().isNotFound());
        download(UUID.randomUUID().toString(), token(hr, "HR_MANAGER")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/documents/{id}/content", id)).andExpect(status().isUnauthorized());

        assertThat(jdbc.queryForList("""
                select details->>'access' from audit_events where action = 'DOCUMENT_VIEWED' and entity_id = ?
                order by occurred_at""", String.class, UUID.fromString(id))).containsExactly("OWNER", "REVIEWER");
        assertThat(jdbc.queryForObject("""
                select count(*) from audit_events where action = 'DOCUMENT_ACCESS_DENIED' and entity_id = ?""",
                Integer.class, UUID.fromString(id))).isEqualTo(3);
    }

    @Test
    void certificatesAreAttachedToOwnLeaveRequestsOnlyAndShownToPermittedReviewers() throws Exception {
        LocalDate monday = LocalDate.now(ZoneId.of("Europe/Berlin")).with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .plusWeeks(1);
        jdbc.update("update employees set holiday_region = 'ZY-NO' where id = ?", owner.employeeId());
        String mine = id(upload(owner, new MockMultipartFile("file", "cert.pdf", "application/pdf", PDF),
                "MEDICAL_CERTIFICATE"));
        String later = id(upload(owner, new MockMultipartFile("file", "page2.jpg", "image/jpeg", JPEG),
                "MEDICAL_CERTIFICATE"));
        String foreign = id(upload(colleague, new MockMultipartFile("file", "other.pdf", "application/pdf", PDF),
                "MEDICAL_CERTIFICATE"));

        mvc.perform(post("/api/v1/me/leave-requests").header(HttpHeaders.AUTHORIZATION, token(owner, "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("type", "SICK", "startDate", monday, "endDate", monday,
                                "documentIds", List.of(foreign)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("documentIds"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));
        String leave = id(mvc.perform(post("/api/v1/me/leave-requests")
                        .header(HttpHeaders.AUTHORIZATION, token(owner, "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("type", "SICK", "startDate", monday, "endDate", monday,
                                "documentIds", List.of(mine)))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.documents.length()").value(1))
                .andExpect(jsonPath("$.documents[0].id").value(mine)));

        attach(leave, foreign, owner).andExpect(status().isBadRequest());
        attach(leave, mine, owner).andExpect(status().isOk()).andExpect(jsonPath("$.documents.length()").value(1));
        attach(leave, later, colleague).andExpect(status().isNotFound());
        attach(leave, later, owner).andExpect(status().isOk()).andExpect(jsonPath("$.documents.length()").value(2));

        // The supervisor reviews the request but can't see the medical attachments; HR can.
        mvc.perform(get("/api/v1/leave-requests/{id}", leave)
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.certificateRequired").value(true))
                .andExpect(jsonPath("$.documents.length()").value(0));
        mvc.perform(get("/api/v1/leave-requests/{id}", leave).header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER")))
                .andExpect(jsonPath("$.documents.length()").value(2));

        // HR's view of the employee's file links each certificate to its sick leave.
        String list = "/api/v1/employees/{employeeId}/documents";
        mvc.perform(get(list, owner.employeeId()).header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER")))
                .andExpect(jsonPath("$.items[?(@.id=='" + mine + "')].leaveRequest.id").value(leave))
                .andExpect(jsonPath("$.items[?(@.id=='" + mine + "')].leaveRequest.type").value("SICK"))
                .andExpect(jsonPath("$.items[?(@.id=='" + later + "')].leaveRequest.startDate")
                        .value(monday.toString()))
                .andExpect(jsonPath("$.items[?(@.id=='" + mine + "')].uploadedBy").isNotEmpty());
        mvc.perform(get(list, owner.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(jsonPath("$.items[*].leaveRequest").isEmpty())
                .andExpect(jsonPath("$.items[*].uploadedBy").isEmpty());
    }

    @Test
    void hrAddsDocumentsToAnEmployeesFileWhichOnlyHrAndTheEmployeeOpen() throws Exception {
        String list = "/api/v1/employees/{employeeId}/documents";
        MockMultipartFile contract = new MockMultipartFile("file", "Arbeitsvertrag.pdf", "application/pdf", PDF);

        String added = id(hrUpload(owner.employeeId(), contract, "CONTRACT", token(hr, "HR_MANAGER"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.category").value("CONTRACT"))
                .andExpect(jsonPath("$.restricted").value(false))
                .andExpect(jsonPath("$.fileName").value("Arbeitsvertrag.pdf"))
                .andExpect(jsonPath("$.uploadedBy").isNotEmpty()));
        assertThat(jdbc.queryForObject("select owner_employee_id from documents where id = ?::uuid", UUID.class,
                added)).isEqualTo(owner.employeeId());

        // Supervisors don't manage employees; admins may not open the employees' documents.
        hrUpload(owner.employeeId(), contract, "SAFETY", token(supervisor, "SUPERVISOR", "EMPLOYEE"))
                .andExpect(status().isForbidden());
        hrUpload(owner.employeeId(), contract, "QUALIFICATION", token(admin, "ADMIN"))
                .andExpect(status().isForbidden());
        hrUpload(UUID.randomUUID(), contract, "CONTRACT", token(hr, "HR_MANAGER")).andExpect(status().isNotFound());
        // The app uploads certificates and other files only.
        upload(owner, contract, "CONTRACT").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("category"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));

        mvc.perform(get(list, owner.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, token(supervisor, "SUPERVISOR", "EMPLOYEE")))
                .andExpect(jsonPath("$.items[?(@.id=='" + added + "')].restricted").value(true));
        download(added, token(owner, "EMPLOYEE")).andExpect(status().isOk());
        download(added, token(hr, "HR_MANAGER")).andExpect(status().isOk());
        download(added, token(supervisor, "SUPERVISOR", "EMPLOYEE")).andExpect(status().isNotFound());
        download(added, token(colleague, "EMPLOYEE")).andExpect(status().isNotFound());
    }

    @Test
    void anEmployeesDocumentListShowsFileDetailsOnlyToThoseWhoMayOpenThem() throws Exception {
        String certificate = id(upload(owner, new MockMultipartFile("file", "Krankmeldung.pdf", "application/pdf", PDF),
                "MEDICAL_CERTIFICATE"));
        String photo = id(upload(owner, new MockMultipartFile("file", "site.jpg", "image/jpeg", JPEG), "OTHER"));
        upload(colleague, new MockMultipartFile("file", "other.pdf", "application/pdf", PDF), "OTHER");
        String list = "/api/v1/employees/{employeeId}/documents";

        mvc.perform(get(list, owner.employeeId()).header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[*].id", containsInAnyOrder(certificate, photo)))
                .andExpect(jsonPath("$.items[?(@.id=='" + certificate + "')].category").value("MEDICAL_CERTIFICATE"))
                .andExpect(jsonPath("$.items[?(@.id=='" + certificate + "')].fileName").value("Krankmeldung.pdf"))
                .andExpect(jsonPath("$.items[?(@.id=='" + certificate + "')].contentType").value("application/pdf"))
                .andExpect(jsonPath("$.items[?(@.id=='" + certificate + "')].sizeBytes").value(PDF.length))
                .andExpect(jsonPath("$.items[?(@.id=='" + certificate + "')].restricted").value(false));
        // Reviewers who read the employee but may not open their documents see only that they exist.
        for (String reviewer : List.of(token(supervisor, "SUPERVISOR", "EMPLOYEE"), token(admin, "ADMIN"))) {
            mvc.perform(get(list, owner.employeeId()).header(HttpHeaders.AUTHORIZATION, reviewer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalItems").value(2))
                    .andExpect(jsonPath("$.items[*].restricted", everyItem(is(true))))
                    .andExpect(jsonPath("$.items[*].category", containsInAnyOrder("MEDICAL_CERTIFICATE", "OTHER")))
                    .andExpect(jsonPath("$.items[*].uploadedAt").isNotEmpty())
                    .andExpect(jsonPath("$.items[*].fileName").isEmpty())
                    .andExpect(jsonPath("$.items[*].contentType").isEmpty())
                    .andExpect(jsonPath("$.items[*].sizeBytes").isEmpty());
        }
        mvc.perform(get(list, owner.employeeId()).header(HttpHeaders.AUTHORIZATION, token(owner, "EMPLOYEE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].fileName", containsInAnyOrder("Krankmeldung.pdf", "site.jpg")));
        mvc.perform(get(list, owner.employeeId()).header(HttpHeaders.AUTHORIZATION, token(colleague, "EMPLOYEE")))
                .andExpect(status().isForbidden());
        mvc.perform(get(list, UUID.randomUUID()).header(HttpHeaders.AUTHORIZATION, token(hr, "HR_MANAGER")))
                .andExpect(status().isNotFound());
        mvc.perform(get(list, owner.employeeId())).andExpect(status().isUnauthorized());

        assertThat(jdbc.queryForList("""
                select details->>'access' from audit_events where action = 'EMPLOYEE_DOCUMENTS_LISTED'
                and entity_id = ? order by occurred_at""", String.class, owner.employeeId()))
                .containsExactly("FULL", "RESTRICTED", "RESTRICTED", "FULL");
    }

    private ResultActions upload(Account account, MockMultipartFile file, String category) throws Exception {
        return mvc.perform(multipart("/api/v1/me/documents").file(file).param("category", category)
                .header(HttpHeaders.AUTHORIZATION, token(account, "EMPLOYEE")));
    }

    private ResultActions hrUpload(UUID employeeId, MockMultipartFile file, String category, String token)
            throws Exception {
        return mvc.perform(multipart("/api/v1/employees/{employeeId}/documents", employeeId).file(file)
                .param("category", category).header(HttpHeaders.AUTHORIZATION, token));
    }

    private ResultActions download(String id, String token) throws Exception {
        return mvc.perform(get("/api/v1/documents/{id}/content", id).header(HttpHeaders.AUTHORIZATION, token));
    }

    private ResultActions attach(String leave, String document, Account account) throws Exception {
        return mvc.perform(post("/api/v1/me/leave-requests/{id}/documents", leave)
                .header(HttpHeaders.AUTHORIZATION, token(account, "EMPLOYEE")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"documentId\":\"" + document + "\"}"));
    }

    private String token(Account account, String... roles) {
        return bearer(tokens.accessToken(account.userId(), account.employeeId(), roles));
    }

    private String id(ResultActions result) throws Exception {
        return (String) json.readValue(result.andReturn().getResponse().getContentAsString(), Map.class).get("id");
    }
}
