package com.fiberglassaa.notifications;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** An Expo push ticket whose receipt is still to be checked. */
@Entity
@Table(name = "push_tickets")
public class PushTicket {

    @Id
    @Column(name = "ticket_id", length = 100)
    private String ticketId;

    @Column(name = "device_id", nullable = false)
    private UUID deviceId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected PushTicket() {
    }

    PushTicket(String ticketId, UUID deviceId, Instant createdAt) {
        this.ticketId = ticketId;
        this.deviceId = deviceId;
        this.createdAt = createdAt;
    }

    public String getTicketId() {
        return ticketId;
    }

    public UUID getDeviceId() {
        return deviceId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
