package com.fiberglassaa.notifications;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class AnnouncementDeliveryTest {

    private static final Instant PUBLISHED = Instant.parse("2026-11-30T09:46:00Z");

    @Test
    void anAppThatWasLastInContactBeforePublishingIsStillWaiting() {
        assertThat(AnnouncementDelivery.status(PUBLISHED, null, null, null))
                .isEqualTo(AnnouncementRecipientStatus.WAITING);
        assertThat(AnnouncementDelivery.status(PUBLISHED, null, null, PUBLISHED.minusSeconds(1)))
                .isEqualTo(AnnouncementRecipientStatus.WAITING);
        assertThat(AnnouncementDelivery.status(PUBLISHED, null, null, PUBLISHED))
                .isEqualTo(AnnouncementRecipientStatus.DELIVERED);
    }

    @Test
    void readingAndConfirmingCountEvenWithoutKnownAppContact() {
        Instant later = PUBLISHED.plusSeconds(60);
        assertThat(AnnouncementDelivery.status(PUBLISHED, later, null, null))
                .isEqualTo(AnnouncementRecipientStatus.READ);
        assertThat(AnnouncementDelivery.status(PUBLISHED, later, later, PUBLISHED.minusSeconds(3600)))
                .isEqualTo(AnnouncementRecipientStatus.CONFIRMED);
    }
}
