package com.fiberglassaa.notifications;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** One user has read one alert. Written with native upserts by {@link AdminAlertRepository}. */
@Entity
@Table(name = "admin_alert_reads")
@IdClass(AdminAlertRead.Key.class)
public class AdminAlertRead {

    /** Composite key: alert and reader. */
    public static class Key implements Serializable {

        private UUID alertId;
        private UUID userId;

        protected Key() {
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Key key && Objects.equals(alertId, key.alertId) && Objects.equals(userId, key.userId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(alertId, userId);
        }
    }

    @Id
    @Column(name = "alert_id")
    private UUID alertId;

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "read_at", nullable = false)
    private Instant readAt;

    protected AdminAlertRead() {
    }

    public UUID getAlertId() {
        return alertId;
    }

    public Instant getReadAt() {
        return readAt;
    }
}
