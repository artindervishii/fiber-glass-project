package com.fiberglassaa.notifications;

import static com.fiberglassaa.attendance.AttendanceTestClient.located;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fiberglassaa.TestData;
import com.fiberglassaa.TestData.Account;
import com.fiberglassaa.attendance.AttendanceIntegrationTestBase;
import com.fiberglassaa.attendance.api.AttendanceEventType;
import com.fiberglassaa.notifications.ExpoPushClient.Message;
import com.fiberglassaa.notifications.ExpoPushClient.Ticket;
import com.jayway.jsonpath.JsonPath;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Work reminders against PostgreSQL: the push through the outbox on its own channel, no inbox entry, clocking in
 * stops the follow-up, days off, the company switch, the worker's switch, and exactly one push when runs overlap.
 */
class WorkRemindersIntegrationTest extends AttendanceIntegrationTestBase {

    /** Thursday. */
    private static final LocalDate DAY = LocalDate.of(2026, 12, 10);

    @MockitoBean
    ExpoPushClient expo;

    @Autowired
    WorkReminders reminders;

    @Autowired
    WorkReminderRepository repository;

    @Autowired
    PushDispatcher dispatcher;

    @Autowired
    TransactionTemplate transactions;

    private final List<UUID> employees = new ArrayList<>();
    private Account worker;

    @BeforeEach
    void setUp() {
        when(expo.enabled()).thenReturn(true);
        worker = workerOnSchedule("09:00", "17:00");
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("update company_settings set work_reminders_enabled = true where id = 1");
        // Other tests share this database: leave no queued push and no reminder-bearing schedule behind.
        for (UUID employeeId : employees) {
            jdbc.update("delete from push_outbox where employee_id = ?", employeeId);
            jdbc.update("update employees set work_schedule_id = ? where id = ?", TestData.DEFAULT_SCHEDULE, employeeId);
        }
    }

    @Test
    void theStartReminderIsAPushOnTheWorkRemindersChannelWithoutAnInboxEntry() {
        jdbc.update("insert into user_preferences (user_id, language) values (?, 'de')", worker.userId());
        clock.setBerlin("2026-12-10T09:00");

        reminders.sendDue();

        assertThat(handled(worker)).containsExactly("CLOCK_IN:true");
        Map<String, Object> push = jdbc.queryForMap(
                "select title, body, data::text as data, channel_id, notification_id, silent from push_outbox where employee_id = ?",
                worker.employeeId());
        assertThat(push.get("title")).isEqualTo("Zeit für den Arbeitsbeginn");
        assertThat((String) push.get("body")).contains("einzustempeln");
        assertThat(push.get("channel_id")).isEqualTo("work-reminders");
        assertThat(push.get("notification_id")).isNull();
        assertThat(push.get("silent")).isEqualTo(false);
        String data = (String) push.get("data");
        assertThat((String) JsonPath.read(data, "$.type")).isEqualTo("WORK_REMINDER");
        assertThat((String) JsonPath.read(data, "$.reminder")).isEqualTo("CLOCK_IN");
        assertThat((String) JsonPath.read(data, "$.screen")).isEqualTo("HOME");
        assertThat((String) JsonPath.read(data, "$.date")).isEqualTo("2026-12-10");
        assertThat(count("select count(*) from notifications where employee_id = ?", worker.employeeId())).isZero();

        // A minute later nothing new: the reminder was sent once.
        clock.setBerlin("2026-12-10T09:01");
        reminders.sendDue();
        assertThat(outbox(worker)).isEqualTo(1);

        when(expo.send(anyList())).thenAnswer(call -> {
            List<Message> messages = call.getArgument(0);
            return messages.stream().map(message -> new Ticket(true, UUID.randomUUID().toString(), null)).toList();
        });
        dispatcher.dispatch();
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Message>> sent = ArgumentCaptor.forClass(List.class);
        verify(expo).send(sent.capture());
        Message message = sent.getValue().stream()
                .filter(candidate -> candidate.to().equals(token(worker))).findFirst().orElseThrow();
        assertThat(message.channelId()).isEqualTo("work-reminders");
        assertThat(message.sound()).isEqualTo("default");
        assertThat(message.data()).containsEntry("screen", "HOME").containsEntry("reminder", "CLOCK_IN")
                .doesNotContainKey("notificationId");
        assertThat(outbox(worker)).isZero();
    }

    @Test
    void clockingInStopsTheFollowUpAndTheEndBringsTheClockOutReminder() throws Exception {
        clock.setBerlin("2026-12-10T09:00");
        reminders.sendDue();
        clock.setBerlin("2026-12-10T09:05");
        api.sync(worker, located(AttendanceEventType.WORK_START, "2026-12-10T09:04"));

        clock.setBerlin("2026-12-10T09:15");
        reminders.sendDue();
        clock.setBerlin("2026-12-10T16:59");
        reminders.sendDue();
        assertThat(handled(worker)).containsExactly("CLOCK_IN:true");

        clock.setBerlin("2026-12-10T17:00");
        reminders.sendDue();
        clock.setBerlin("2026-12-10T17:10");
        api.sync(worker, located(AttendanceEventType.WORK_STOP, "2026-12-10T17:09"));
        clock.setBerlin("2026-12-10T17:15");
        reminders.sendDue();

        assertThat(handled(worker)).containsExactly("CLOCK_IN:true", "CLOCK_OUT:true");
        assertThat(outbox(worker)).isEqualTo(2);
    }

    @Test
    void holidaysAndApprovedLeaveHaveNoRemindersButPendingLeaveDoes() {
        String region = "DE-Q" + ThreadLocalRandom.current().nextInt(10);
        jdbc.update("update employees set holiday_region = ? where id = ?", region, worker.employeeId());
        jdbc.update("insert into public_holidays (region, holiday_date, name) values (?, ?, 'Test holiday') on conflict do nothing",
                region, DAY);
        Account onLeave = workerOnSchedule("09:00", "17:00");
        leave(onLeave, "SICK", "APPROVED", DAY);
        Account pending = workerOnSchedule("09:00", "17:00");
        leave(pending, "ANNUAL", "PENDING", DAY);

        clock.setBerlin("2026-12-10T09:00");
        reminders.sendDue();

        assertThat(handled(worker)).isEmpty();
        assertThat(handled(onLeave)).isEmpty();
        assertThat(handled(pending)).containsExactly("CLOCK_IN:true");
    }

    @Test
    void theCompanySwitchTurnsAllRemindersOff() {
        jdbc.update("update company_settings set work_reminders_enabled = false where id = 1");
        clock.setBerlin("2026-12-10T09:00");

        assertThat(reminders.sendDue()).isZero();
        assertThat(handled(worker)).isEmpty();
    }

    @Test
    void aWorkerWhoSwitchedRemindersOffGetsNoPushAndNoLaterRetry() {
        jdbc.update("insert into user_preferences (user_id, language, notify_work_reminders) values (?, 'en', false)",
                worker.userId());
        clock.setBerlin("2026-12-10T09:00");
        reminders.sendDue();

        assertThat(handled(worker)).containsExactly("CLOCK_IN:false");
        assertThat(outbox(worker)).isZero();
    }

    @Test
    void aRunOverlappingAnOpenClaimWaitsForItAndSendsNothing() throws Exception {
        clock.setBerlin("2026-12-10T09:00");
        Instant now = clock.instant();
        CountDownLatch claimed = new CountDownLatch(1);
        CountDownLatch otherRunStarted = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<?> first = pool.submit(() -> transactions.executeWithoutResult(status -> {
                repository.claim(worker.employeeId(), DAY, "CLOCK_IN", now, now);
                claimed.countDown();
                await(otherRunStarted);
                // Keeps the claim uncommitted while the other run reaches the same row.
                sleep(500);
            }));
            await(claimed);
            Future<Integer> second = pool.submit(() -> {
                otherRunStarted.countDown();
                return reminders.sendDue();
            });
            first.get(10, TimeUnit.SECONDS);
            second.get(10, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }

        assertThat(handled(worker)).containsExactly("CLOCK_IN:false");
        assertThat(outbox(worker)).isZero();
    }

    @Test
    void simultaneousRunsQueueExactlyOnePush() throws Exception {
        clock.setBerlin("2026-12-10T09:20");
        int runs = 4;
        CyclicBarrier start = new CyclicBarrier(runs);
        ExecutorService pool = Executors.newFixedThreadPool(runs);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < runs; i++) {
                results.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    return reminders.sendDue();
                }));
            }
            for (Future<Integer> result : results) {
                result.get(20, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }

        assertThat(handled(worker)).containsExactly("CLOCK_IN_FOLLOW_UP:true");
        assertThat(outbox(worker)).isEqualTo(1);
    }

    // --- helpers -----------------------------------------------------------------------------------------------

    /** An employee with a device whose schedule runs from start to end every day of the week. */
    private Account workerOnSchedule(String start, String end) {
        Account account = data.account("EMPLOYEE");
        UUID schedule = UUID.randomUUID();
        jdbc.update("insert into work_schedules (id, name) values (?, ?)", schedule, TestData.unique("Reminders"));
        for (int day = 1; day <= 7; day++) {
            jdbc.update("""
                    insert into work_schedule_days (work_schedule_id, day_of_week, target_minutes, start_time, end_time)
                    values (?, ?, 480, cast(? as time), cast(? as time))""", schedule, day, start, end);
        }
        jdbc.update("update employees set work_schedule_id = ? where id = ?", schedule, account.employeeId());
        jdbc.update("""
                insert into push_devices (user_id, employee_id, device_id, platform, push_token, app_version, created_at,
                    updated_at)
                values (?, ?, ?, 'ANDROID', ?, '1.0.0', now(), now())""",
                account.userId(), account.employeeId(), TestData.unique("device"), token(account));
        employees.add(account.employeeId());
        return account;
    }

    private static String token(Account account) {
        return "ExponentPushToken[" + account.employeeNumber() + "]";
    }

    private void leave(Account account, String type, String status, LocalDate day) {
        boolean decided = "APPROVED".equals(status);
        UUID decider = null;
        if (decided) {
            decider = UUID.randomUUID();
            jdbc.update("insert into users (id, password_hash, status) values (?, 'not-a-hash', 'ACTIVE')", decider);
        }
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                insert into leave_requests (id, request_number, employee_id, type, start_date, end_date, working_days,
                    status, submitted_at, decided_at, decided_by_user_id)
                values (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)""",
                id, "L-2098-" + (100000 + ThreadLocalRandom.current().nextInt(900000)), account.employeeId(), type,
                day, day, status, now, decided ? now : null, decider);
        jdbc.update("insert into leave_request_days (leave_request_id, leave_date, paid) values (?, ?, true)", id, day);
    }

    /** "KIND:pushed" of the employee's reminders, in the order they were claimed. */
    private List<String> handled(Account account) {
        return jdbc.queryForList("""
                select kind || ':' || pushed from work_reminders where employee_id = ? order by created_at, kind""",
                String.class, account.employeeId());
    }

    private int outbox(Account account) {
        return count("select count(*) from push_outbox where employee_id = ?", account.employeeId());
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(10, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }
}
