package com.fiberglassaa.reports;

import static com.fiberglassaa.attendance.AttendanceTestClient.event;
import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_END;
import static com.fiberglassaa.attendance.api.AttendanceEventType.BREAK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_START;
import static com.fiberglassaa.attendance.api.AttendanceEventType.WORK_STOP;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.AttendanceTestClient;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Choosing columns, totals rows, the catalog's last export, and personal report templates with versions. */
class ReportColumnsAndTemplatesTest extends AttendanceIntegrationTestBase {

    private static final String TEMPLATES = "/api/v1/reports/templates";

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    Account worker;
    Account supervisor;
    String reviewer;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-27T11:44");
        worker = data.account("EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, worker.employeeId());
        data.supervisor(team, supervisor.employeeId());
        UUID site = assignedJobSite(worker.employeeId());
        for (String date : List.of("2026-11-23", "2026-11-24")) {
            api.sync(worker, located(WORK_START, date + "T07:00", site), event(BREAK_START, date + "T12:00"),
                    event(BREAK_END, date + "T12:30"), located(WORK_STOP, date + "T15:30"));
        }
        reviewer = api.bearer(supervisor, "SUPERVISOR", "EMPLOYEE");
    }

    @Test
    void chosenColumnsAndTotalsShapeTheFile() throws Exception {
        String preview = api.postRaw(reviewer, "/api/v1/reports/preview", Map.of("report", "WORKING_HOURS",
                        "parameters", week(), "columns", List.of("date", "workedMinutes", "employeeNumber")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<List<String>>read(preview, "$.columns[*].key"))
                .containsExactly("date", "workedMinutes", "employeeNumber");
        assertThat(AttendanceTestClient.<List<Object>>read(preview, "$.rows[0]"))
                .containsExactly("2026-11-23", 480, worker.employeeNumber());
        // The summary covers every row and column of the report, chosen or not.
        assertThat(AttendanceTestClient.<Integer>read(preview, "$.summary.rows"))
                .isEqualTo(AttendanceTestClient.<Integer>read(preview, "$.totalRows"));
        assertThat(AttendanceTestClient.<Integer>read(preview, "$.summary.employees")).isEqualTo(1);
        assertThat(AttendanceTestClient.<List<Integer>>read(preview,
                "$.summary.totals[?(@.column=='workedMinutes')].value")).containsExactly(960);
        assertThat(AttendanceTestClient.<List<Integer>>read(preview,
                "$.summary.totals[?(@.column=='breakMinutes')].value")).containsExactly(60);
        for (List<String> invalid : List.of(List.of("date", "date"), List.of("salary"), List.<String>of())) {
            api.postRaw(reviewer, "/api/v1/reports/preview", Map.of("report", "WORKING_HOURS", "parameters", week(),
                    "columns", invalid)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors[0].field").value("columns"));
        }

        Map<String, Object> request = new HashMap<>();
        request.put("report", "WORKING_HOURS");
        request.put("format", "CSV");
        request.put("parameters", week());
        request.put("columns", List.of("employeeNumber", "date", "workedMinutes"));
        request.put("includeTotals", true);
        request.put("language", "en");
        String started = api.postRaw(reviewer, "/api/v1/reports/exports", request).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.columns.length()").value(3))
                .andExpect(jsonPath("$.includeTotals").value(true))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(AttendanceTestClient.read(started, "$.id"));
        assertThat(AttendanceTestClient.<String>read(awaitDone(id), "$.status")).isEqualTo("READY");
        String csv = new String(perform(get("/api/v1/reports/exports/{id}/file", id)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
        String number = worker.employeeNumber();
        // Monday and Tuesday worked, Wednesday to Friday have a target (rows), then the totals.
        assertThat(csv.lines().toList()).containsExactly("﻿Employee ID;Date;Recorded",
                number + ";2026-11-23;480", number + ";2026-11-24;480", number + ";2026-11-25;0",
                number + ";2026-11-26;0", number + ";2026-11-27;0", number + ";Total;960", "Company total;;960");

        String plain = api.postRaw(reviewer, "/api/v1/reports/exports", Map.of("report", "WORKING_HOURS",
                        "format", "CSV", "parameters", week())).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.columns").doesNotExist())
                .andExpect(jsonPath("$.includeTotals").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(AttendanceTestClient.<String>read(plain, "$.id")).isNotBlank();

        String definitions = api.fetch(reviewer, "/api/v1/reports/definitions");
        assertThat(AttendanceTestClient.<List<String>>read(definitions,
                "$[?(@.key=='WORKING_HOURS')].lastExportedAt")).hasSize(1);
        assertThat(AttendanceTestClient.<List<String>>read(definitions,
                "$[?(@.key=='OVERTIME')].lastExportedAt")).isEmpty();
    }

    @Test
    void templatesArePersonalNamedOnceAndVersioned() throws Exception {
        Map<String, Object> template = new HashMap<>();
        template.put("name", "Crew week");
        template.put("report", "WORKING_HOURS");
        template.put("format", "XLSX");
        template.put("parameters", week());
        template.put("columns", List.of("employeeName", "workedMinutes"));
        template.put("includeTotals", true);
        String created = api.postRaw(reviewer, TEMPLATES, template).andExpect(status().isCreated())
                .andExpect(jsonPath("$.version").value(0))
                .andExpect(jsonPath("$.parameters.from").value("2026-11-23"))
                .andExpect(jsonPath("$.columns[1]").value("workedMinutes"))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(AttendanceTestClient.read(created, "$.id"));

        template.put("name", "crew WEEK ");
        api.postRaw(reviewer, TEMPLATES, template).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("NOT_ALLOWED"));

        template.put("name", "Crew week (all columns)");
        template.remove("columns");
        template.put("version", 0);
        perform(put(TEMPLATES + "/{id}", id), template).andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.columns").doesNotExist());
        perform(put(TEMPLATES + "/{id}", id), template).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        template.remove("version");
        perform(put(TEMPLATES + "/{id}", id), template).andExpect(status().isBadRequest());

        assertThat(AttendanceTestClient.<List<String>>read(api.fetch(reviewer, TEMPLATES), "$.items[*].name"))
                .containsExactly("Crew week (all columns)");

        // Nobody else sees it; an employee may not save reports they cannot run.
        Account other = data.account("SUPERVISOR", "EMPLOYEE");
        String otherBearer = api.bearer(other, "SUPERVISOR", "EMPLOYEE");
        api.getRaw(otherBearer, TEMPLATES + "/" + id).andExpect(status().isNotFound());
        assertThat(AttendanceTestClient.<Integer>read(api.fetch(otherBearer, TEMPLATES), "$.totalItems")).isZero();
        api.postRaw(api.employee(worker), TEMPLATES, template).andExpect(status().isForbidden());

        perform(delete(TEMPLATES + "/{id}", id), null).andExpect(status().isNoContent());
        api.getRaw(reviewer, TEMPLATES + "/" + id).andExpect(status().isNotFound());
        mvc.perform(get(TEMPLATES)).andExpect(status().isUnauthorized());
    }

    private Map<String, Object> week() {
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("from", "2026-11-23");
        parameters.put("to", "2026-11-27");
        parameters.put("employeeId", worker.employeeId().toString());
        return parameters;
    }

    private String awaitDone(UUID exportId) throws Exception {
        for (int attempt = 0; attempt < 600; attempt++) {
            String body = api.fetch(reviewer, "/api/v1/reports/exports/{id}", exportId);
            String state = AttendanceTestClient.read(body, "$.status");
            if (!state.equals("QUEUED") && !state.equals("RUNNING")) {
                return body;
            }
            Thread.sleep(50);
        }
        throw new AssertionError("Export " + exportId + " did not finish");
    }

    private ResultActions perform(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header("Authorization", reviewer));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, Object body) throws Exception {
        if (body == null) {
            return perform(request);
        }
        return perform(request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }
}
