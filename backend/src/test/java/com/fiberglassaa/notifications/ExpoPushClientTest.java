package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fiberglassaa.notifications.ExpoPushClient.Message;
import com.fiberglassaa.notifications.ExpoPushClient.Receipt;
import com.fiberglassaa.notifications.ExpoPushClient.Ticket;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

class ExpoPushClientTest {

    private static final String URL = "https://exp.test/push";

    @Test
    void withoutAnAccessTokenPushIsDisabled() {
        ExpoPushClient client = new ExpoPushClient(" ", RestClient.builder());

        assertThat(client.enabled()).isFalse();
        assertThatThrownBy(() -> client.send(List.of())).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void sendsInBatchesOfAHundredAndReadsTheTickets() {
        RestClient.Builder builder = RestClient.builder().baseUrl(URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ExpoPushClient client = new ExpoPushClient("secret-token", builder);
        List<Message> messages = new ArrayList<>();
        for (int i = 0; i < 120; i++) {
            // The second one is silent (an IMPORTANT announcement): no sound key, on the app's quiet channel.
            messages.add(Message.of("ExponentPushToken[device" + i + "]", "Leave request", "Your leave request was updated.",
                    Map.of("screen", "LEAVE_REQUEST"), i == 1));
        }
        server.expect(requestTo(URL + "/send"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer secret-token"))
                .andExpect(jsonPath("$.length()").value(100))
                .andExpect(jsonPath("$[0].to").value("ExponentPushToken[device0]"))
                .andExpect(jsonPath("$[0].title").value("Leave request"))
                .andExpect(jsonPath("$[0].data.screen").value("LEAVE_REQUEST"))
                .andExpect(jsonPath("$[0].sound").value("default"))
                .andExpect(jsonPath("$[0].channelId").doesNotExist())
                .andExpect(jsonPath("$[1].sound").doesNotExist())
                .andExpect(jsonPath("$[1].channelId").value("quiet"))
                .andExpect(jsonPath("$[1].priority").value("high"))
                .andRespond(withSuccess(okTickets(0, 100), MediaType.APPLICATION_JSON));
        server.expect(requestTo(URL + "/send"))
                .andExpect(jsonPath("$.length()").value(20))
                .andRespond(withSuccess("""
                        {"data":[%s,{"status":"error","message":"not registered",
                          "details":{"error":"DeviceNotRegistered"}}]}""".formatted(okTicketList(100, 118)),
                        MediaType.APPLICATION_JSON));

        List<Ticket> tickets = client.send(messages);

        server.verify();
        assertThat(tickets).hasSize(120);
        assertThat(tickets.getFirst()).isEqualTo(new Ticket(true, "ticket-0", null));
        assertThat(tickets.getLast()).isEqualTo(new Ticket(false, null, "DeviceNotRegistered"));
    }

    @Test
    void readsReceipts() {
        RestClient.Builder builder = RestClient.builder().baseUrl(URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ExpoPushClient client = new ExpoPushClient("secret-token", builder);
        server.expect(requestTo(URL + "/getReceipts"))
                .andExpect(jsonPath("$.ids.length()").value(2))
                .andRespond(withSuccess("""
                        {"data":{"a":{"status":"ok"},"b":{"status":"error","details":{"error":"DeviceNotRegistered"}}}}""",
                        MediaType.APPLICATION_JSON));

        Map<String, Receipt> receipts = client.receipts(List.of("a", "b"));

        assertThat(receipts).containsEntry("a", new Receipt(true, null))
                .containsEntry("b", new Receipt(false, "DeviceNotRegistered"));
    }

    @Test
    void serverErrorsReachTheCaller() {
        RestClient.Builder builder = RestClient.builder().baseUrl(URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ExpoPushClient client = new ExpoPushClient("secret-token", builder);
        server.expect(requestTo(URL + "/send")).andRespond(withServerError());

        assertThatThrownBy(() -> client.send(List.of(Message.of("ExponentPushToken[x]", "t", "b", Map.of(), false))))
                .isInstanceOf(RestClientException.class);
    }

    @Test
    void everyKindHasAGenericTextInEveryLanguage() {
        for (PushKind kind : PushKind.values()) {
            for (String language : List.of("en", "de", "sq")) {
                PushKind.Text text = kind.text(language);
                assertThat(text.title()).isNotBlank();
                assertThat(text.body()).isNotBlank().doesNotContainPattern("\\d").doesNotContain("{");
            }
            assertThat(kind.text("fr")).isEqualTo(kind.text("en"));
            assertThat(kind.text("de")).isNotEqualTo(kind.text("en"));
        }
    }

    private static String okTickets(int from, int to) {
        return "{\"data\":[" + okTicketList(from, to - 1) + "]}";
    }

    private static String okTicketList(int fromInclusive, int toInclusive) {
        return IntStream.rangeClosed(fromInclusive, toInclusive)
                .mapToObj(i -> "{\"status\":\"ok\",\"id\":\"ticket-" + i + "\"}")
                .collect(Collectors.joining(","));
    }
}
