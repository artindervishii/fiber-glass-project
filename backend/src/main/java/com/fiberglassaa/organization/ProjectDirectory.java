package com.fiberglassaa.organization;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Project lookups for other modules (reports). */
@Service
@Transactional(readOnly = true)
public class ProjectDirectory {

    /** A project's ID, code (e.g. {@code FG-P-2026-014}) and name. */
    public record ProjectLabel(UUID id, String code, String name) {
    }

    private final ProjectRepository projects;

    ProjectDirectory(ProjectRepository projects) {
        this.projects = projects;
    }

    public Optional<ProjectLabel> find(UUID projectId) {
        return projects.findById(projectId).map(ProjectDirectory::label);
    }

    /** Labels for many projects in one query; unknown IDs are left out. */
    public Map<UUID, ProjectLabel> labels(Collection<UUID> projectIds) {
        if (projectIds.isEmpty()) {
            return Map.of();
        }
        return projects.findAllByIdIn(Set.copyOf(projectIds)).stream()
                .map(ProjectDirectory::label)
                .collect(Collectors.toMap(ProjectLabel::id, Function.identity()));
    }

    private static ProjectLabel label(Project project) {
        return new ProjectLabel(project.getId(), project.getCode(), project.getName());
    }
}
