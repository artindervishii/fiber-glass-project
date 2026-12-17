package com.fiberglassaa.notifications;

import static com.fiberglassaa.TestTokens.bearer;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.TestTokens;
import com.fiberglassaa.common.events.DailyLimitReached;
import com.fiberglassaa.common.events.Decision;
import com.fiberglassaa.common.events.LeaveRequestDecided;
import com.fiberglassaa.common.events.MissedClockOutDetected;
import com.fiberglassaa.common.events.TimeCorrectionDecided;
import com.fiberglassaa.notifications.ExpoPushClient.Message;
import com.fiberglassaa.notifications.ExpoPushClient.Receipt;
import com.fiberglassaa.notifications.ExpoPushClient.Ticket;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;

/** Push delivery with Expo replaced by a mock: preferences, quiet hours, batching, retries and receipts. */
@IntegrationTest
class PushDeliveryTest {

    @MockitoBean
    ExpoPushClient expo;

    @Autowired
    PushDispatcher dispatcher;

    @Autowired
    MockMvc mvc;

    @Autowired
    TestData data;

    @Autowired
    TestTokens tokens;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    TransactionTemplate transactions;

    Account me;
    String phone;
    String tablet;

    @BeforeEach
    void setUp() throws Exception {
        when(expo.enabled()).thenReturn(true);
        jdbc.update("delete from push_outbox");
        jdbc.update("delete from push_tickets");
        me = data.account("EMPLOYEE");
        phone = TestData.unique("phone");
        tablet = TestData.unique("tablet");
        register(phone, "ExponentPushToken[phone" + me.employeeNumber() + "]");
        register(tablet, "ExponentPushToken[tablet" + me.employeeNumber() + "]");
    }

    @Test
    void genericLocalisedTextGoesToEveryDeviceOfTheEmployee() {
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'sq')", me.userId());
        when(expo.send(anyList())).thenAnswer(call -> okTickets(call.getArgument(0)));
        LocalDate day = LocalDate.parse("2026-11-26");

        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), day));
        int sent = dispatcher.dispatch();

        assertThat(sent).isEqualTo(2);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Message>> captor = ArgumentCaptor.forClass(List.class);
        verify(expo).send(captor.capture());
        assertThat(captor.getValue()).extracting(Message::to).containsExactlyInAnyOrder(
                "ExponentPushToken[phone" + me.employeeNumber() + "]", "ExponentPushToken[tablet" + me.employeeNumber() + "]");
        Message message = captor.getValue().getFirst();
        assertThat(message.title()).isEqualTo("Koha e punës");
        assertThat(message.body()).doesNotContain("26").doesNotContain(me.employeeNumber());
        assertThat(message.data()).containsEntry("screen", "DAY").containsEntry("date", "2026-11-26")
                .containsKey("notificationId").doesNotContainKey("id").hasSize(3);
        // Pushes other than announcements ring on the app's default channel.
        assertThat(message.sound()).isEqualTo("default");
        assertThat(message.channelId()).isNull();
        assertThat(count("select count(*) from push_outbox where employee_id = ?", me.employeeId())).isZero();
        assertThat(count("select count(*) from push_tickets t join push_devices d on d.id = t.device_id where d.user_id = ?",
                me.userId())).isEqualTo(2);
    }

    @Test
    void preferencesAndQuietHoursDecideAboutThePushButNeverAboutTheNotification() {
        LocalTime now = LocalTime.now(ZoneId.of("Europe/Berlin"));
        jdbc.update("""
                insert into user_preferences (user_id, language, notify_correction_updates, quiet_hours_enabled,
                    quiet_hours_start, quiet_hours_end)
                values (?, 'en', false, true, ?, ?)""", me.userId(), now.minusHours(1), now.plusHours(1));

        publish(new TimeCorrectionDecided(UUID.randomUUID(), me.employeeId(), LocalDate.parse("2026-11-10"),
                Decision.APPROVED, Instant.now(), null));
        publish(new LeaveRequestDecided(UUID.randomUUID(), me.employeeId(), Decision.APPROVED, Instant.now()));
        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-26")));
        publish(new DailyLimitReached(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-30")));

        // Correction: category switched off. Leave: unknown request, nothing to tell. Quiet hours mute the rest,
        // except the missed clock-out reminder. The daily limit is the app's own local reminder: nothing here.
        assertThat(count("select count(*) from notifications where employee_id = ?", me.employeeId())).isEqualTo(2);
        assertThat(jdbc.queryForList("select body from push_outbox where employee_id = ? order by created_at",
                String.class, me.employeeId()))
                .containsExactly("A working day has no clock-out. Open the app to check.");
    }

    @Test
    void anAnnouncementPushShowsItsTitleButNeverItsBody() throws Exception {
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'de')", me.userId());
        Account hr = data.account("HR_MANAGER", "EMPLOYEE");
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());

        mvc.perform(post("/api/v1/announcements")
                        .header(HttpHeaders.AUTHORIZATION, TestTokens.bearer(tokens.accessToken(hr.userId(),
                                hr.employeeId(), "HR_MANAGER", "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"audience": "TEAMS", "teamIds": ["%s"], "title": " Winter safety briefing ",
                                 "body": "Thursday 07:00 at the Leipzig depot"}""".formatted(team)))
                .andExpect(status().isCreated());

        assertThat(jdbc.queryForList("select title || ' | ' || body from push_outbox where employee_id = ?",
                String.class, me.employeeId())).containsExactly("Team-Update | Winter safety briefing");
    }

    @Test
    void aReminderPushesTheAnnouncementAgainWithoutANewNotification() throws Exception {
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'en')", me.userId());
        Account hr = data.account("HR_MANAGER", "EMPLOYEE");
        String hrBearer = bearer(tokens.accessToken(hr.userId(), hr.employeeId(), "HR_MANAGER", "EMPLOYEE"));
        UUID team = data.team(TestData.unique("Crew"), true);
        data.member(team, me.employeeId());
        String created = mvc.perform(post("/api/v1/announcements").header(HttpHeaders.AUTHORIZATION, hrBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"audience": "TEAMS", "teamIds": ["%s"], "title": "Winter tyre check",
                                 "body": "All vans need winter tyres by Tuesday.", "confirmationRequested": true}"""
                                .formatted(team)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(created, "$.id");
        jdbc.update("delete from push_outbox");

        mvc.perform(post("/api/v1/announcements/{id}/reminders", id).header(HttpHeaders.AUTHORIZATION, hrBearer))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForList("select title || ' | ' || body from push_outbox where employee_id = ?",
                String.class, me.employeeId())).containsExactly("Team update | Winter tyre check");
        assertThat(count("select count(*) from notifications where employee_id = ?", me.employeeId())).isEqualTo(1);

        // Once confirmed there is nobody left to remind.
        mvc.perform(post("/api/v1/me/announcements/{id}/confirm", id).header(HttpHeaders.AUTHORIZATION,
                bearer(tokens.accessToken(me.userId(), me.employeeId(), "EMPLOYEE")))).andExpect(status().isNoContent());
        jdbc.update("delete from push_outbox");
        mvc.perform(post("/api/v1/announcements/{id}/reminders", id).header(HttpHeaders.AUTHORIZATION, hrBearer))
                .andExpect(status().isOk());
        assertThat(count("select count(*) from push_outbox where employee_id = ?", me.employeeId())).isZero();
    }

    @Test
    void devicesExpoDoesNotKnowAreRemoved() {
        when(expo.send(anyList())).thenAnswer(call -> {
            List<Message> messages = call.getArgument(0);
            return messages.stream().map(message -> message.to().contains("phone")
                    ? new Ticket(false, null, ExpoPushClient.DEVICE_NOT_REGISTERED)
                    : new Ticket(true, "ticket-" + UUID.randomUUID(), null)).toList();
        });

        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-26")));
        dispatcher.dispatch();

        assertThat(devices()).containsExactly(tablet);

        // The receipt for the tablet says it's gone too.
        String ticket = jdbc.queryForObject("select ticket_id from push_tickets", String.class);
        jdbc.update("update push_tickets set created_at = now() - interval '20 minutes'");
        when(expo.receipts(anyCollection())).thenReturn(Map.of(ticket, new Receipt(false, ExpoPushClient.DEVICE_NOT_REGISTERED)));
        dispatcher.checkReceipts();

        assertThat(devices()).isEmpty();
        assertThat(count("select count(*) from push_tickets where ticket_id = ?", ticket)).isZero();
    }

    @Test
    void failedSendsAreRetriedAndDroppedAfterThreeAttempts() {
        when(expo.send(anyList())).thenThrow(new ResourceAccessException("Expo is down"));
        publish(new MissedClockOutDetected(me.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-26")));

        dispatcher.dispatch();
        assertThat(count("select attempts from push_outbox where employee_id = ?", me.employeeId())).isEqualTo(1);
        // Not due yet: nothing is sent again.
        dispatcher.dispatch();
        assertThat(count("select attempts from push_outbox where employee_id = ?", me.employeeId())).isEqualTo(1);

        // The database's now() can run seconds ahead of the dispatcher's clock (Docker VM), so the margin is a minute.
        jdbc.update("update push_outbox set next_attempt_at = now() - interval '1 minute'");
        dispatcher.dispatch();
        assertThat(count("select attempts from push_outbox where employee_id = ?", me.employeeId())).isEqualTo(2);
        jdbc.update("update push_outbox set next_attempt_at = now() - interval '1 minute'");
        dispatcher.dispatch();
        assertThat(count("select count(*) from push_outbox where employee_id = ?", me.employeeId())).isZero();
    }

    @Test
    void employeesWithoutDevicesGetNoPushes() {
        Account other = data.account("EMPLOYEE");

        publish(new MissedClockOutDetected(other.employeeId(), UUID.randomUUID(), LocalDate.parse("2026-11-26")));

        assertThat(count("select count(*) from push_outbox where employee_id = ?", other.employeeId())).isZero();
        assertThat(count("select count(*) from notifications where employee_id = ?", other.employeeId())).isEqualTo(1);
        dispatcher.dispatch();
        verify(expo, never()).send(anyList());
    }

    private void register(String deviceId, String pushToken) throws Exception {
        mvc.perform(put("/api/v1/me/devices/{id}", deviceId)
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokens.accessToken(me.userId(), me.employeeId(), "EMPLOYEE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"platform\":\"ANDROID\",\"appVersion\":\"1.0.0\",\"pushToken\":\"" + pushToken + "\"}"))
                .andExpect(status().isNoContent());
    }

    private void publish(Object event) {
        transactions.executeWithoutResult(status -> events.publishEvent(event));
    }

    private List<String> devices() {
        return jdbc.queryForList("select device_id from push_devices where user_id = ? order by device_id", String.class,
                me.userId());
    }

    private int count(String sql, Object argument) {
        Integer value = jdbc.queryForObject(sql, Integer.class, argument);
        return value == null ? 0 : value;
    }

    private static List<Ticket> okTickets(List<Message> messages) {
        return messages.stream().map(message -> new Ticket(true, "ticket-" + UUID.randomUUID(), null)).toList();
    }
}
