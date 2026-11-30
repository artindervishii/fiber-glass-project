package com.fiberglassaa.notifications;

import com.fiberglassaa.audit.AuditService;
import com.fiberglassaa.common.api.IdName;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.common.events.AnnouncementPublished;
import com.fiberglassaa.common.security.AccessScope;
import com.fiberglassaa.common.security.CurrentUserProvider;
import com.fiberglassaa.common.security.GlobalPermission;
import com.fiberglassaa.identity.EmployeeDirectory;
import com.fiberglassaa.identity.EmployeeInfo;
import com.fiberglassaa.notifications.api.AnnouncementAudience;
import com.fiberglassaa.notifications.api.AnnouncementResponse;
import com.fiberglassaa.notifications.api.CreateAnnouncementRequest;
import com.fiberglassaa.organization.TeamDirectory;
import java.time.Clock;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Company announcements (every active employee) and team updates (active members of the given teams). The
 * audience and the team names are stored as published; only the audience can open the announcement. The author
 * is not part of it.
 */
@Service
public class AnnouncementService {

    private final AnnouncementRepository announcements;
    private final EmployeeDirectory employees;
    private final TeamDirectory teams;
    private final AccessScope accessScope;
    private final CurrentUserProvider currentUser;
    private final ApplicationEventPublisher events;
    private final AuditService audit;
    private final Clock clock;

    public AnnouncementService(AnnouncementRepository announcements, EmployeeDirectory employees, TeamDirectory teams,
                               AccessScope accessScope, CurrentUserProvider currentUser,
                               ApplicationEventPublisher events, AuditService audit, Clock clock) {
        this.announcements = announcements;
        this.employees = employees;
        this.teams = teams;
        this.accessScope = accessScope;
        this.currentUser = currentUser;
        this.events = events;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public AnnouncementResponse publish(CreateAnnouncementRequest request) {
        accessScope.require(GlobalPermission.ANNOUNCEMENTS_PUBLISH);
        UUID author = currentUser.current().employeeId();
        if (request.eventEndsAt() != null
                && (request.eventStartsAt() == null || request.eventEndsAt().isBefore(request.eventStartsAt()))) {
            throw ApiException.invalidField("eventEndsAt", FieldErrorCode.INVALID);
        }
        List<UUID> teamIds = request.teamIds() == null ? List.of() : List.copyOf(new LinkedHashSet<>(request.teamIds()));
        List<AnnouncementTeam> targetTeams = List.of();
        Set<UUID> audience;
        if (request.audience() == AnnouncementAudience.ALL) {
            if (!teamIds.isEmpty()) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
            }
            audience = new HashSet<>(employees.activeEmployeeIds());
        } else {
            if (teamIds.isEmpty()) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.REQUIRED);
            }
            Map<UUID, IdName> known = teams.refs(teamIds);
            Set<UUID> members = teams.membersOf(teamIds);
            Set<UUID> teamsWithMembers = teams.teamsOf(members).values().stream().map(IdName::id)
                    .collect(Collectors.toSet());
            // Unknown teams and teams without members are refused: the update would reach nobody there.
            if (!known.keySet().containsAll(teamIds) || !teamsWithMembers.containsAll(teamIds)) {
                throw ApiException.invalidField("teamIds", FieldErrorCode.NOT_ALLOWED);
            }
            targetTeams = teamIds.stream().map(id -> new AnnouncementTeam(id, known.get(id).name())).toList();
            audience = employees.findAll(members).values().stream().filter(EmployeeInfo::active)
                    .map(EmployeeInfo::id).collect(Collectors.toSet());
        }
        if (author != null) {
            audience.remove(author);
        }
        Announcement announcement = announcements.save(new Announcement(request.title().strip(), request.body().strip(),
                request.audience(), targetTeams, audience, accessScope.currentUserId(), author,
                request.eventStartsAt(), request.eventEndsAt(), blankToNull(request.locationName()),
                blankToNull(request.locationAddress()), clock.instant()));
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("audience", request.audience());
        details.put("teamIds", teamIds);
        details.put("recipientCount", announcement.getRecipientCount());
        audit.record("ANNOUNCEMENT_PUBLISHED", "ANNOUNCEMENT", announcement.getId(), null, details);
        events.publishEvent(new AnnouncementPublished(announcement.getId()));
        return toResponse(announcement, true);
    }

    /** An announcement the caller received; NOT_FOUND for everyone outside its audience. */
    @Transactional(readOnly = true)
    public AnnouncementResponse getMine(UUID announcementId) {
        UUID me = accessScope.currentEmployeeId();
        if (!announcements.isRecipient(announcementId, me)) {
            throw ApiException.notFound("Announcement not found.");
        }
        return toResponse(announcements.findById(announcementId).orElseThrow(), false);
    }

    private AnnouncementResponse toResponse(Announcement announcement, boolean management) {
        EmployeeInfo author = announcement.getPublishedByEmployeeId() == null ? null
                : employees.find(announcement.getPublishedByEmployeeId()).orElse(null);
        List<IdName> targetTeams = announcement.getTeams().stream()
                .map(team -> new IdName(team.getTeamId(), team.getName())).toList();
        return new AnnouncementResponse(announcement.getId(), announcement.getTitle(), announcement.getBody(),
                announcement.getAudience(), targetTeams, announcement.getPublishedAt(),
                author == null ? null : author.displayName(), author == null ? null : author.jobTitle(),
                announcement.getEventStartsAt(), announcement.getEventEndsAt(), announcement.getLocationName(),
                announcement.getLocationAddress(), management ? announcement.getRecipientCount() : null);
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
