import type { JobSite, TeamAssignment } from './api';

/** "Coppistraße 22, 04157 Leipzig"; absent when the site has no address. */
export function siteAddress(site: Pick<JobSite, 'addressLine' | 'postalCode' | 'city'>): string | undefined {
  const town = [site.postalCode, site.city].filter(Boolean).join(' ');
  const text = [site.addressLine, town].filter(Boolean).join(', ');
  return text || undefined;
}

/** Whether the site has a pin (the backend takes latitude and longitude only together). */
export function isLocated(site: Pick<JobSite, 'latitude' | 'longitude'>): boolean {
  return site.latitude !== undefined && site.longitude !== undefined;
}

export type AssignmentPhase = 'current' | 'upcoming' | 'ended';

/** Where an assignment stands on a day (ISO dates compare as text). */
export function assignmentPhase(assignment: Pick<TeamAssignment, 'validFrom' | 'validTo'>, today: string) {
  if (assignment.validFrom > today) return 'upcoming' satisfies AssignmentPhase;
  if (assignment.validTo !== undefined && assignment.validTo < today)
    return 'ended' satisfies AssignmentPhase;
  return 'current' satisfies AssignmentPhase;
}

/** The teams working at one site: those assigned to it and those assigned to all of the project's sites. */
export function teamsAtSite(assignments: readonly TeamAssignment[], siteId: string, today: string) {
  return assignments.filter(
    (assignment) =>
      (assignment.jobSite === undefined || assignment.jobSite.id === siteId) &&
      assignmentPhase(assignment, today) !== 'ended',
  );
}

/** Current and upcoming assignments first (by start), ended ones last (most recent first). */
export function sortAssignments(assignments: readonly TeamAssignment[], today: string): TeamAssignment[] {
  const rank = (assignment: TeamAssignment) => (assignmentPhase(assignment, today) === 'ended' ? 1 : 0);
  return [...assignments].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return rank(a) === 0 ? a.validFrom.localeCompare(b.validFrom) : b.validFrom.localeCompare(a.validFrom);
  });
}

/** A coordinate typed by a person ("51,3397" or "51.3397") as a number, or undefined when empty or invalid. */
export function parseCoordinate(text: string): number | undefined {
  const normalized = text.trim().replace(',', '.');
  if (normalized === '' || !/^-?\d{1,3}(\.\d+)?$/.test(normalized)) return undefined;
  return Number(normalized);
}
