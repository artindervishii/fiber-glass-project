package com.fiberglassaa.qualifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

/**
 * The daily qualification check on Thursday 26 Nov 2026: one notification and one dashboard alert per record and
 * state, only for the current record of a type, visible to qualifications.manage holders but never about themselves.
 * Other tests' records may be checked by the same run, so every assertion names this test's records.
 */
class QualificationRemindersTest extends AttendanceIntegrationTestBase {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 26);

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    QualificationReminders reminders;

    Account worker;
    Account hr;
    Account otherHr;
    Account supervisor;
    UUID type;

    @BeforeEach
    void setUp() throws Exception {
        clock.setBerlin("2026-11-26T07:00");
        worker = data.account("EMPLOYEE");
        hr = data.account("HR_MANAGER", "EMPLOYEE");
        otherHr = data.account("HR_MANAGER", "EMPLOYEE");
        supervisor = data.account("SUPERVISOR", "EMPLOYEE");
        UUID crew = data.team(TestData.unique("Crew"), true);
        data.member(crew, worker.employeeId());
        data.member(crew, hr.employeeId());
        data.supervisor(crew, supervisor.employeeId());
        type = type(TestData.unique("First aid"), 30);
    }

    @Test
    void eachRecordIsRemindedOncePerStateAndOnlyItsCurrentRecordCounts() throws Exception {
        UUID soon = record(worker, type, TODAY.minusYears(2), TODAY.plusDays(10));
        UUID expired = record(worker, type(TestData.unique("Heights"), 30), TODAY.minusYears(1), TODAY.minusDays(3));
        UUID valid = record(worker, type(TestData.unique("Driving"), 30), TODAY.minusYears(1), TODAY.plusYears(1));
        UUID renewedType = type(TestData.unique("Splicing"), 30);
        UUID superseded = record(worker, renewedType, TODAY.minusYears(3), TODAY.minusDays(40));
        record(worker, renewedType, TODAY.minusDays(40), TODAY.plusYears(2));

        reminders.run();

        assertThat(notifications(worker, "QUALIFICATION_EXPIRING")).containsExactly(soon.toString());
        assertThat(notifications(worker, "QUALIFICATION_EXPIRED")).containsExactly(expired.toString());
        assertThat(jdbc.queryForObject("""
                select target_screen || ':' || coalesce(cast(target_id as text), '-') || ':'
                       || (params ->> 'typeName') || ':' || (params ->> 'expiresOn')
                from notifications where employee_id = ? and type = 'QUALIFICATION_EXPIRING'""", String.class,
                worker.employeeId())).startsWith("QUALIFICATIONS:-:First aid").endsWith(":2026-12-06");
        assertThat(openAlerts(soon)).containsExactly("QUALIFICATION_EXPIRING");
        assertThat(openAlerts(expired)).containsExactly("QUALIFICATION_EXPIRED");
        assertThat(openAlerts(valid)).isEmpty();
        assertThat(openAlerts(superseded)).isEmpty();
        assertThat(jdbc.queryForObject("""
                select category || ':' || global_permission || ':' || cast(employee_id as text) from admin_alerts
                where target_id = ?""", String.class, soon))
                .isEqualTo("COMPLIANCE:QUALIFICATIONS_MANAGE:" + worker.employeeId());

        // A second run (the same day, or after a restart) sends nothing again.
        reminders.run();
        assertThat(notifications(worker, "QUALIFICATION_EXPIRING")).hasSize(1);
        assertThat(notifications(worker, "QUALIFICATION_EXPIRED")).hasSize(1);
        assertThat(count("select count(*) from admin_alerts where target_id in (?, ?)", soon, expired)).isEqualTo(2);

        // Eleven days later the expiring record has expired: its alert is replaced, the employee told once more.
        clock.setBerlin("2026-12-07T07:00");
        reminders.run();
        assertThat(notifications(worker, "QUALIFICATION_EXPIRED")).containsExactlyInAnyOrder(expired.toString(),
                soon.toString());
        assertThat(openAlerts(soon)).containsExactly("QUALIFICATION_EXPIRED");
        assertThat(count("select count(*) from admin_alerts where target_id = ? and resolved_at is not null", soon))
                .isEqualTo(1);
    }

    @Test
    void theAlertGoesToManagersButNeverToTheEmployeeItIsAbout() throws Exception {
        UUID ownRecord = record(hr, type, TODAY.minusYears(2), TODAY.plusDays(5));
        reminders.run();
        UUID alert = jdbc.queryForObject("select id from admin_alerts where target_id = ?", UUID.class, ownRecord);

        markRead(otherHr, alert, "HR_MANAGER", "EMPLOYEE").andExpect(status().isNoContent());
        // The manager it is about, and a supervisor without qualifications.manage, don't see it.
        markRead(hr, alert, "HR_MANAGER", "EMPLOYEE").andExpect(status().isNotFound());
        markRead(supervisor, alert, "SUPERVISOR", "EMPLOYEE").andExpect(status().isNotFound());
        markRead(worker, alert, "EMPLOYEE").andExpect(status().isNotFound());
    }

    @Test
    void aNewExpiryDateClosesTheAlertAndRemindsAgainForTheNewDate() throws Exception {
        UUID record = record(worker, type, TODAY.minusYears(2), TODAY.plusDays(10));
        reminders.run();
        assertThat(openAlerts(record)).containsExactly("QUALIFICATION_EXPIRING");

        change(record, TODAY.plusDays(20), 0);
        assertThat(openAlerts(record)).isEmpty();
        assertThat(count("""
                select count(*) from qualifications
                where id = ? and expiring_notified_at is null and expired_notified_at is null""", record))
                .isEqualTo(1);

        reminders.run();
        assertThat(openAlerts(record)).containsExactly("QUALIFICATION_EXPIRING");
        assertThat(notifications(worker, "QUALIFICATION_EXPIRING")).hasSize(2);

        // A renewal far ahead closes the alert and stays quiet.
        change(record, TODAY.plusYears(2), 1);
        reminders.run();
        assertThat(openAlerts(record)).isEmpty();
        assertThat(notifications(worker, "QUALIFICATION_EXPIRING")).hasSize(2);
    }

    @Test
    void correctingTheTypeRaisesTheAlertAgainUnderTheCorrectName() throws Exception {
        UUID record = record(worker, type, TODAY.minusYears(2), TODAY.plusDays(10));
        reminders.run();
        UUID corrected = type(TestData.unique("Road works safety"), 30);

        change(record, corrected, TODAY.plusDays(10), 0);
        assertThat(openAlerts(record)).isEmpty();
        reminders.run();

        assertThat(openAlerts(record)).containsExactly("QUALIFICATION_EXPIRING");
        assertThat(jdbc.queryForObject("""
                select params ->> 'typeName' from admin_alerts where target_id = ? and resolved_at is null""",
                String.class, record)).startsWith("Road works safety");
        // The employee was already told about this date; an office correction doesn't notify them again.
        assertThat(notifications(worker, "QUALIFICATION_EXPIRING")).containsExactly(record.toString());
    }

    @Test
    void addingTheNewCertificateClosesTheOldRecordsAlert() throws Exception {
        UUID old = record(worker, type, TODAY.minusYears(2), TODAY.minusDays(1));
        reminders.run();
        assertThat(openAlerts(old)).containsExactly("QUALIFICATION_EXPIRED");

        record(worker, type, TODAY, TODAY.plusYears(2));
        assertThat(openAlerts(old)).isEmpty();
    }

    private List<String> notifications(Account account, String notificationType) {
        return jdbc.queryForList("""
                select params ->> 'qualificationId' from notifications where employee_id = ? and type = ?
                order by created_at""", String.class, account.employeeId(), notificationType);
    }

    private List<String> openAlerts(UUID qualificationId) {
        return jdbc.queryForList("""
                select type from admin_alerts where target_type = 'QUALIFICATION' and target_id = ?
                  and resolved_at is null""", String.class, qualificationId);
    }

    private org.springframework.test.web.servlet.ResultActions markRead(Account account, UUID alert, String... roles)
            throws Exception {
        return mvc.perform(post("/api/v1/alerts/{id}/read", alert)
                .header(HttpHeaders.AUTHORIZATION, api.bearer(account, roles)));
    }

    private UUID type(String name, int reminderDays) throws Exception {
        String response = mvc.perform(post("/api/v1/qualification-types")
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(hr, "HR_MANAGER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("name", name, "reminderDays", reminderDays))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(response).get("id").asString());
    }

    private UUID record(Account employee, UUID typeId, LocalDate issuedOn, LocalDate expiresOn) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("typeId", typeId);
        body.put("issuedOn", issuedOn.toString());
        body.put("expiresOn", expiresOn.toString());
        String response = mvc.perform(post("/api/v1/employees/{id}/qualifications", employee.employeeId())
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(otherHr, "HR_MANAGER", "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return UUID.fromString(json.readTree(response).get("id").asString());
    }

    private void change(UUID record, LocalDate expiresOn, long version) throws Exception {
        change(record, type, expiresOn, version);
    }

    private void change(UUID record, UUID typeId, LocalDate expiresOn, long version) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("typeId", typeId);
        body.put("issuedOn", TODAY.minusYears(2).toString());
        body.put("expiresOn", expiresOn.toString());
        body.put("version", version);
        mvc.perform(put("/api/v1/qualifications/{id}", record)
                        .header(HttpHeaders.AUTHORIZATION, api.bearer(otherHr, "HR_MANAGER", "EMPLOYEE"))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isOk());
    }
}
