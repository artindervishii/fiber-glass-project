package com.fiberglassaa.notifications;

import com.fiberglassaa.notifications.api.AnnouncementRecipientStatus;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * The delivery and read status of an announcement for one recipient. A confirmation counts as reading it, and
 * reading it as delivery; otherwise it is delivered once the recipient's app has been in contact since it was
 * published. Push receipts are not used: Expo's receipt says the push service took the message, not that the
 * phone showed it.
 */
final class AnnouncementDelivery {

    private AnnouncementDelivery() {
    }

    static AnnouncementRecipientStatus status(Instant publishedAt, @Nullable Instant readAt,
                                              @Nullable Instant confirmedAt, @Nullable Instant lastAppContact) {
        if (confirmedAt != null) {
            return AnnouncementRecipientStatus.CONFIRMED;
        }
        if (readAt != null) {
            return AnnouncementRecipientStatus.READ;
        }
        return reached(publishedAt, lastAppContact) ? AnnouncementRecipientStatus.DELIVERED
                : AnnouncementRecipientStatus.WAITING;
    }

    /** Whether the recipient's app has been in contact since the announcement was published. */
    static boolean reached(Instant publishedAt, @Nullable Instant lastAppContact) {
        return lastAppContact != null && !lastAppContact.isBefore(publishedAt);
    }
}
