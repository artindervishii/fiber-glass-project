package com.fiberglassaa.notifications;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.util.UUID;

/** A target team of an announcement, with its name when the announcement was published. */
@Embeddable
public class AnnouncementTeam {

    @Column(name = "team_id", nullable = false)
    private UUID teamId;

    @Column(name = "team_name", nullable = false, length = 100)
    private String name;

    protected AnnouncementTeam() {
    }

    AnnouncementTeam(UUID teamId, String name) {
        this.teamId = teamId;
        this.name = name;
    }

    public UUID getTeamId() {
        return teamId;
    }

    public String getName() {
        return name;
    }
}
