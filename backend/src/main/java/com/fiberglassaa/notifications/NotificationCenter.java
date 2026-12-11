package com.fiberglassaa.notifications;

import com.fiberglassaa.identity.EmployeePreferences;
import com.fiberglassaa.identity.PreferencesDirectory;
import com.fiberglassaa.notifications.api.AnnouncementPriority;
import com.fiberglassaa.notifications.api.NotificationTarget;
import com.fiberglassaa.notifications.api.NotificationType;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Creates in-app notifications and queues their pushes. The in-app notification always exists; the push
 * is queued only when push is configured, the employee has a device with a token, wants the category and
 * is not in quiet hours (timer reminders ignore quiet hours). Announcements follow their priority: NORMAL ones get
 * no push, IMPORTANT ones a push without sound, URGENT ones a push with sound like every other push.
 */
@Service
class NotificationCenter {

    private final NotificationRepository notifications;
    private final PushOutboxRepository outbox;
    private final PushDeviceRepository devices;
    private final PreferencesDirectory preferences;
    private final ExpoPushClient push;
    private final JsonMapper json;
    private final Clock clock;

    NotificationCenter(NotificationRepository notifications, PushOutboxRepository outbox, PushDeviceRepository devices,
                       PreferencesDirectory preferences, ExpoPushClient push, JsonMapper json, Clock clock) {
        this.notifications = notifications;
        this.outbox = outbox;
        this.devices = devices;
        this.preferences = preferences;
        this.push = push;
        this.json = json;
        this.clock = clock;
    }

    /**
     * A notification to create.
     *
     * @param sourceKey   identifies the event per employee; a second draft with the same key is ignored
     * @param priority    announcements only
     * @param pinnedUntil IMPORTANT announcements only
     */
    record Draft(UUID employeeId, NotificationType type, Map<String, String> params, @Nullable String title,
                 @Nullable String body, NotificationTarget target, @Nullable String sourceKey, PushKind push,
                 @Nullable AnnouncementPriority priority, @Nullable Instant pinnedUntil) {

        Draft {
            params = Map.copyOf(params);
        }

        /** A notification that is not an announcement. */
        Draft(UUID employeeId, NotificationType type, Map<String, String> params, @Nullable String title,
              @Nullable String body, NotificationTarget target, @Nullable String sourceKey, PushKind push) {
            this(employeeId, type, params, title, body, target, sourceKey, push, null, null);
        }
    }

    /** Creates the notifications (skipping ones already created for the same source) and queues pushes. */
    @Transactional
    List<Notification> deliver(List<Draft> drafts) {
        if (drafts.isEmpty()) {
            return List.of();
        }
        Instant now = clock.instant();
        Set<UUID> employeeIds = drafts.stream().map(Draft::employeeId).collect(Collectors.toSet());
        Pushable pushable = pushable(employeeIds);
        List<Notification> created = new ArrayList<>();
        for (Draft draft : drafts) {
            if (draft.sourceKey() != null
                    && notifications.existsByEmployeeIdAndSourceKey(draft.employeeId(), draft.sourceKey())) {
                continue;
            }
            Notification notification = notifications.save(new Notification(draft.employeeId(), draft.type(),
                    json.writeValueAsString(draft.params()), draft.title(), draft.body(), draft.target().screen(),
                    draft.target().id(), draft.target().date(), draft.sourceKey(), draft.priority(),
                    draft.pinnedUntil(), now));
            created.add(notification);
            if (draft.priority() == AnnouncementPriority.NORMAL) {
                continue;
            }
            Map<String, String> data = new LinkedHashMap<>();
            data.put("notificationId", notification.getId().toString());
            data.putAll(targetData(draft.target()));
            pushable.enqueue(draft, notification.getId(), data, now);
        }
        return created;
    }

    /**
     * Queues another push for notifications that already exist, such as a reminder: nothing new appears in the
     * app's list. The employees' devices, preferences and quiet hours decide as for a new one. A reminder is always
     * pushed, also for a NORMAL announcement; only URGENT ones play a sound.
     */
    @Transactional
    void pushAgain(List<Notification> existing, PushKind kind) {
        if (existing.isEmpty()) {
            return;
        }
        Instant now = clock.instant();
        Pushable pushable = pushable(existing.stream().map(Notification::getEmployeeId).collect(Collectors.toSet()));
        for (Notification notification : existing) {
            NotificationTarget target = new NotificationTarget(notification.getTargetScreen(),
                    notification.getTargetId(), notification.getTargetDate());
            Draft draft = new Draft(notification.getEmployeeId(), notification.getType(), Map.of(),
                    notification.getTitle(), notification.getBody(), target, null, kind, notification.getPriority(),
                    null);
            Map<String, String> data = new LinkedHashMap<>();
            data.put("notificationId", notification.getId().toString());
            data.putAll(targetData(target));
            pushable.enqueue(draft, notification.getId(), data, now);
        }
    }

    /**
     * Queues a push that has no in-app notification behind it, such as a work reminder (they would only pile up in
     * the app's list). Devices, the employee's preferences and quiet hours decide as for any other push; the kind
     * chooses the Android channel. Returns whether a push was queued.
     *
     * @param data where the app goes when the push is tapped; never text, names or other personal values
     */
    @Transactional
    boolean pushOnly(UUID employeeId, PushKind kind, Map<String, String> data) {
        Instant now = clock.instant();
        EmployeePreferences prefs = pushable(Set.of(employeeId)).wanting(employeeId, kind, now);
        if (prefs == null) {
            return false;
        }
        PushKind.Text text = kind.text(prefs.language());
        outbox.save(new PushOutboxItem(employeeId, null, text.title(), text.body(), json.writeValueAsString(data),
                false, kind.channelId(), now));
        return true;
    }

    private Pushable pushable(Set<UUID> employeeIds) {
        if (!push.enabled()) {
            return new Pushable(Map.of(), Set.of());
        }
        Set<UUID> withDevice = devices.findByEmployeeIdInAndPushTokenIsNotNull(employeeIds).stream()
                .map(PushDevice::getEmployeeId).collect(Collectors.toSet());
        return new Pushable(withDevice.isEmpty() ? Map.of() : preferences.forEmployees(withDevice), withDevice);
    }

    /** Push decisions for one batch of employees. */
    private final class Pushable {

        private final Map<UUID, EmployeePreferences> preferencesByEmployee;
        private final Set<UUID> withDevice;

        Pushable(Map<UUID, EmployeePreferences> preferencesByEmployee, Set<UUID> withDevice) {
            this.preferencesByEmployee = preferencesByEmployee;
            this.withDevice = withDevice;
        }

        /** The employee's preferences when a push of this kind may go out now; absent when it may not. */
        @Nullable EmployeePreferences wanting(UUID employeeId, PushKind kind, Instant now) {
            EmployeePreferences prefs = preferencesByEmployee.get(employeeId);
            if (!withDevice.contains(employeeId) || prefs == null || !prefs.notifications().wants(kind.category())
                    || (!kind.ignoresQuietHours() && prefs.inQuietHours(now))) {
                return null;
            }
            return prefs;
        }

        void enqueue(Draft draft, UUID notificationId, Map<String, String> data, Instant now) {
            UUID employeeId = draft.employeeId();
            PushKind kind = draft.push();
            EmployeePreferences prefs = wanting(employeeId, kind, now);
            if (prefs == null) {
                return;
            }
            PushKind.Text text = kind.text(prefs.language());
            String title = draft.title();
            String body = kind.showsTitle() && title != null && !title.isBlank() ? title.strip() : text.body();
            boolean silent = draft.priority() != null && draft.priority() != AnnouncementPriority.URGENT;
            Map<String, String> payload = data;
            if (draft.priority() != null) {
                // Lets the app's foreground handler play a sound for URGENT announcements only.
                payload = new LinkedHashMap<>(data);
                payload.put("priority", draft.priority().name());
            }
            outbox.save(new PushOutboxItem(employeeId, notificationId, text.title(), body,
                    json.writeValueAsString(payload), silent, now));
        }
    }

    /**
     * Where the app goes when the push is tapped, shaped like {@link NotificationTarget}: {@code screen},
     * {@code id?}, {@code date?}. Never text, names or other personal values. Announcement pushes also carry their
     * {@code priority}.
     */
    private static Map<String, String> targetData(NotificationTarget target) {
        Map<String, String> data = new LinkedHashMap<>();
        data.put("screen", target.screen().name());
        if (target.id() != null) {
            data.put("id", target.id().toString());
        }
        if (target.date() != null) {
            data.put("date", target.date().toString());
        }
        return data;
    }
}
