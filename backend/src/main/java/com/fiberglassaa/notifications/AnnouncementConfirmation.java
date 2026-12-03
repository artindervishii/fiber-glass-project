package com.fiberglassaa.notifications;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** A recipient's confirmation that they have read an announcement that asked for it. Written once, never changed. */
@Entity
@Table(name = "announcement_confirmations")
class AnnouncementConfirmation {

    @EmbeddedId
    private Key key;

    @Column(name = "confirmed_at", nullable = false)
    private Instant confirmedAt;

    protected AnnouncementConfirmation() {
    }

    UUID getAnnouncementId() {
        return key.announcementId;
    }

    UUID getEmployeeId() {
        return key.employeeId;
    }

    Instant getConfirmedAt() {
        return confirmedAt;
    }

    @Embeddable
    static class Key implements Serializable {

        @Column(name = "announcement_id", nullable = false)
        private UUID announcementId;

        @Column(name = "employee_id", nullable = false)
        private UUID employeeId;

        protected Key() {
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Key key && announcementId.equals(key.announcementId)
                    && employeeId.equals(key.employeeId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(announcementId, employeeId);
        }
    }
}
