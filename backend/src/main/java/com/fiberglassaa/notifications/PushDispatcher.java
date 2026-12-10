package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.ExpoPushClient.Message;
import com.fiberglassaa.notifications.ExpoPushClient.Receipt;
import com.fiberglassaa.notifications.ExpoPushClient.Ticket;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends queued pushes in batches and checks Expo's receipts. A failed send is retried with back-off and
 * dropped after {@value #MAX_ATTEMPTS} attempts; devices Expo reports as not registered are removed.
 * {@link PushJobs} runs both on a schedule.
 */
@Component
class PushDispatcher {

    static final int MAX_ATTEMPTS = 3;
    private static final int OUTBOX_BATCH = 500;
    private static final Duration RECEIPT_DELAY = Duration.ofMinutes(15);
    private static final Duration TICKET_LIFETIME = Duration.ofHours(24);
    private static final Logger log = LoggerFactory.getLogger(PushDispatcher.class);

    private final PushOutboxRepository outbox;
    private final PushDeviceRepository devices;
    private final PushTicketRepository tickets;
    private final ExpoPushClient client;
    private final JsonMapper json;
    private final Clock clock;

    PushDispatcher(PushOutboxRepository outbox, PushDeviceRepository devices, PushTicketRepository tickets,
                   ExpoPushClient client, JsonMapper json, Clock clock) {
        this.outbox = outbox;
        this.devices = devices;
        this.tickets = tickets;
        this.client = client;
        this.json = json;
        this.clock = clock;
    }

    boolean enabled() {
        return client.enabled();
    }

    /** Sends one batch of due pushes. Returns the number of messages handed to Expo. */
    @Transactional
    int dispatch() {
        Instant now = clock.instant();
        List<PushOutboxItem> due = outbox.lockDue(now, PageRequest.of(0, OUTBOX_BATCH));
        if (due.isEmpty()) {
            return 0;
        }
        Map<UUID, List<PushDevice>> devicesByEmployee = devices.findByEmployeeIdInAndPushTokenIsNotNull(
                        due.stream().map(PushOutboxItem::getEmployeeId).collect(Collectors.toSet()))
                .stream().collect(Collectors.groupingBy(PushDevice::getEmployeeId));
        List<Message> messages = new ArrayList<>();
        List<PushDevice> recipients = new ArrayList<>();
        for (PushOutboxItem item : due) {
            Map<String, String> data = json.readValue(item.getData(), new TypeReference<Map<String, String>>() { });
            for (PushDevice device : devicesByEmployee.getOrDefault(item.getEmployeeId(), List.of())) {
                messages.add(Message.of(device.getPushToken(), item.getTitle(), item.getBody(), data, item.isSilent(),
                        item.getChannelId()));
                recipients.add(device);
            }
        }
        if (messages.isEmpty()) {
            outbox.deleteAll(due);
            return 0;
        }
        List<Ticket> results;
        try {
            results = client.send(messages);
        } catch (RestClientException ex) {
            retryLater(due, now, ex);
            return 0;
        }
        Set<UUID> unregistered = new HashSet<>();
        for (int i = 0; i < results.size(); i++) {
            Ticket ticket = results.get(i);
            PushDevice device = recipients.get(i);
            if (ticket.ok() && ticket.id() != null) {
                tickets.save(new PushTicket(ticket.id(), device.getId(), now));
            } else if (ExpoPushClient.DEVICE_NOT_REGISTERED.equals(ticket.error())) {
                unregistered.add(device.getId());
            } else {
                log.warn("Expo refused a push: {}", ticket.error());
            }
        }
        outbox.deleteAll(due);
        removeDevices(unregistered);
        return messages.size();
    }

    /** Reads receipts of tickets old enough to have one; removes devices that are no longer registered. */
    @Transactional
    int checkReceipts() {
        Instant now = clock.instant();
        List<PushTicket> pending = tickets.findByCreatedAtBeforeOrderByCreatedAt(now.minus(RECEIPT_DELAY),
                PageRequest.of(0, ExpoPushClient.RECEIPT_BATCH));
        if (!pending.isEmpty()) {
            Map<String, Receipt> receipts;
            try {
                receipts = client.receipts(pending.stream().map(PushTicket::getTicketId).toList());
            } catch (RestClientException ex) {
                log.warn("Could not read push receipts: {}", ex.getClass().getSimpleName());
                return 0;
            }
            Map<String, PushTicket> byId = pending.stream()
                    .collect(Collectors.toMap(PushTicket::getTicketId, Function.identity()));
            Set<UUID> unregistered = new HashSet<>();
            receipts.forEach((id, receipt) -> {
                PushTicket ticket = byId.get(id);
                if (ticket == null) {
                    return;
                }
                if (ExpoPushClient.DEVICE_NOT_REGISTERED.equals(receipt.error())) {
                    unregistered.add(ticket.getDeviceId());
                } else if (!receipt.ok()) {
                    log.warn("Push was not delivered: {}", receipt.error());
                }
                tickets.delete(ticket);
            });
            tickets.flush();
            removeDevices(unregistered);
        }
        tickets.deleteOlderThan(now.minus(TICKET_LIFETIME));
        return pending.size();
    }

    private void retryLater(List<PushOutboxItem> due, Instant now, RestClientException ex) {
        log.warn("Expo push request failed, {} pushes will be retried: {}", due.size(), ex.getClass().getSimpleName());
        List<PushOutboxItem> dropped = new ArrayList<>();
        for (PushOutboxItem item : due) {
            if (item.getAttempts() + 1 >= MAX_ATTEMPTS) {
                dropped.add(item);
            } else {
                item.failed(now.plus(Duration.ofMinutes(1L << item.getAttempts())));
            }
        }
        if (!dropped.isEmpty()) {
            log.warn("Dropped {} pushes after {} attempts", dropped.size(), MAX_ATTEMPTS);
            outbox.deleteAll(dropped);
        }
    }

    private void removeDevices(Set<UUID> deviceIds) {
        if (!deviceIds.isEmpty()) {
            log.info("Removing {} push registrations Expo reports as not registered", deviceIds.size());
            devices.deleteByIds(deviceIds);
        }
    }
}
