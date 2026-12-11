package com.fiberglassaa.notifications;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Sends pushes through the Expo Push API and reads their receipts. Disabled (no requests at all) when
 * {@code EXPO_ACCESS_TOKEN} is not set; that is logged once at startup.
 */
@Component
class ExpoPushClient {

    static final String DEVICE_NOT_REGISTERED = "DeviceNotRegistered";
    static final int SEND_BATCH = 100;
    static final int RECEIPT_BATCH = 1000;

    private static final Logger log = LoggerFactory.getLogger(ExpoPushClient.class);
    private static final String DEFAULT_URL = "https://exp.host/--/api/v2/push";

    private final @Nullable RestClient rest;

    @Autowired
    ExpoPushClient(@Value("${app.push.expo-access-token:}") String accessToken,
                   @Value("${app.push.expo-api-url:" + DEFAULT_URL + "}") String apiUrl) {
        this(accessToken, RestClient.builder().baseUrl(apiUrl).requestFactory(requestFactory()));
    }

    /** For tests: the builder may be bound to a mock server. */
    ExpoPushClient(String accessToken, RestClient.Builder builder) {
        if (accessToken == null || accessToken.isBlank()) {
            log.info("Push notifications are disabled: EXPO_ACCESS_TOKEN is not set");
            this.rest = null;
        } else {
            this.rest = builder
                    .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken.strip())
                    .defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                    .build();
        }
    }

    boolean enabled() {
        return rest != null;
    }

    /**
     * The Android notification channel of silent pushes. From Android 8 the channel, not {@code sound}, decides
     * whether a push rings; the app creates this one with high importance and no sound. Pushes with sound have no
     * channel and use the app's {@code default} channel.
     */
    static final String QUIET_CHANNEL = "quiet";

    /** One push to one device. {@code data} reaches the app only, it is never shown. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Message(String to, String title, String body, Map<String, String> data, @Nullable String sound,
                   @Nullable String channelId, String priority) {

        static Message of(String to, String title, String body, Map<String, String> data, boolean silent) {
            return of(to, title, body, data, silent, null);
        }

        /** A push on a channel of its own (e.g. work reminders); silent pushes always use {@code quiet}. */
        static Message of(String to, String title, String body, Map<String, String> data, boolean silent,
                          @Nullable String channelId) {
            return new Message(to, title, body, data, silent ? null : "default",
                    silent ? QUIET_CHANNEL : channelId, "high");
        }
    }

    /** Expo's answer for one message: {@code id} when accepted, {@code error} (e.g. DeviceNotRegistered) when not. */
    record Ticket(boolean ok, @Nullable String id, @Nullable String error) {
    }

    /** Delivery receipt of an accepted message. */
    record Receipt(boolean ok, @Nullable String error) {
    }

    /**
     * Sends the messages in batches of 100. The tickets are in message order.
     *
     * @throws org.springframework.web.client.RestClientException when Expo can't be reached or refuses a batch
     */
    List<Ticket> send(List<Message> messages) {
        RestClient client = requireEnabled();
        List<Ticket> tickets = new ArrayList<>(messages.size());
        for (int from = 0; from < messages.size(); from += SEND_BATCH) {
            List<Message> batch = messages.subList(from, Math.min(messages.size(), from + SEND_BATCH));
            TicketsResponse response = client.post().uri("/send").contentType(MediaType.APPLICATION_JSON)
                    .body(batch).retrieve().body(TicketsResponse.class);
            List<ExpoStatus> data = response == null || response.data() == null ? List.of() : response.data();
            for (int i = 0; i < batch.size(); i++) {
                tickets.add(i < data.size() ? data.get(i).toTicket()
                        : new Ticket(false, null, "MissingTicket"));
            }
        }
        return tickets;
    }

    /** Receipts of the given ticket IDs, in batches of 1000; IDs without a receipt yet are left out. */
    Map<String, Receipt> receipts(Collection<String> ticketIds) {
        RestClient client = requireEnabled();
        List<String> ids = List.copyOf(ticketIds);
        Map<String, Receipt> result = new HashMap<>();
        for (int from = 0; from < ids.size(); from += RECEIPT_BATCH) {
            List<String> batch = ids.subList(from, Math.min(ids.size(), from + RECEIPT_BATCH));
            ReceiptsResponse response = client.post().uri("/getReceipts").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("ids", batch)).retrieve().body(ReceiptsResponse.class);
            if (response != null && response.data() != null) {
                response.data().forEach((id, status) -> result.put(id, status.toReceipt()));
            }
        }
        return result;
    }

    private RestClient requireEnabled() {
        if (rest == null) {
            throw new IllegalStateException("Push notifications are disabled");
        }
        return rest;
    }

    private static JdkClientHttpRequestFactory requestFactory() {
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(20));
        return factory;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record TicketsResponse(@Nullable List<ExpoStatus> data) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ReceiptsResponse(@Nullable Map<String, ExpoStatus> data) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ExpoStatus(@Nullable String status, @Nullable String id, @Nullable Details details) {

        Ticket toTicket() {
            return new Ticket("ok".equals(status), id, error());
        }

        Receipt toReceipt() {
            return new Receipt("ok".equals(status), error());
        }

        private @Nullable String error() {
            if ("ok".equals(status)) {
                return null;
            }
            return details != null && details.error() != null ? details.error() : "Unknown";
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Details(@Nullable String error) {
    }
}
