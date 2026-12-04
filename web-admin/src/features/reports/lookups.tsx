'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { FilterChip, FilterChipClear } from '@/components/form/FilterChip';
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/overlay/Menu';
import type { components } from '@/api/schema';
import { api, BFF_BASE_URL, unwrap } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

/*
 * Lookups and helpers that the approval, leave, project, announcement and report screens share: the teams the
 * account may see (for filters and pickers) and downloads through the dashboard server.
 */

export type TeamSummary = components['schemas']['TeamSummaryResponse'];

export const lookupKeys = {
  teams: (active: boolean) => ['lookups', 'teams', active] as const,
};

/** Teams the account may see (supervisors: theirs; teams.manage: all), by name. */
export function useTeams(active = true) {
  return useQuery({
    queryKey: lookupKeys.teams(active),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/api/v1/teams', {
          params: { query: { active, page: 0, size: 200, sort: ['name,asc'] } },
          signal,
        }),
      ),
    staleTime: 5 * 60_000,
  });
}

/** A "Team" filter chip with a menu of the teams the account may see. */
export function TeamFilter({
  value,
  onChange,
  label,
}: {
  value: string | undefined;
  onChange: (teamId: string | undefined) => void;
  label?: string;
}) {
  const t = useTranslations('reports.lookups');
  const teams = useTeams();
  const chosen = teams.data?.items.find((team) => team.id === value);
  const name = label ?? t('team');
  return (
    <span className="inline-flex">
      <Menu>
        <MenuTrigger asChild>
          <FilterChip label={name} value={value ? (chosen?.name ?? t('oneTeam')) : undefined} />
        </MenuTrigger>
        <MenuContent
          align="start"
          label={name}
          className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto"
        >
          {teams.isPending ? (
            <p className="px-8 py-6 fga-caption text-admin-text-tertiary">{t('loadingTeams')}</p>
          ) : teams.isError ? (
            <p role="alert" className="px-8 py-6 fga-caption text-status-danger-text">
              {t('teamsFailed')}
            </p>
          ) : teams.data.items.length === 0 ? (
            <p className="px-8 py-6 fga-caption text-admin-text-tertiary">{t('noTeams')}</p>
          ) : (
            <MenuRadioGroup value={value ?? ''} onValueChange={(next) => onChange(next || undefined)}>
              {teams.data.items.map((team) => (
                <MenuRadioItem key={team.id} value={team.id}>
                  {team.name}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          )}
        </MenuContent>
      </Menu>
      {value ? <FilterChipClear label={name} onClear={() => onChange(undefined)} /> : null}
    </span>
  );
}

/** The dashboard-server address of a backend path (`/api/v1/...`). */
export function bffUrl(path: string): string {
  return `${BFF_BASE_URL}${path}`;
}

function fileNameOf(response: Response, fallback: string): string {
  const header = response.headers.get('content-disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? fallback;
}

/**
 * Fetches a file through the dashboard server (which adds the session's token), never from a cache: the backend
 * marks files no-store. Throws an ApiError when the backend refuses (expired, not allowed), so the caller can say
 * why.
 */
export async function fetchThroughBff(
  path: string,
  fallbackName: string,
): Promise<{ blob: Blob; fileName: string }> {
  let response: Response;
  try {
    response = await fetch(bffUrl(path), { credentials: 'same-origin', cache: 'no-store' });
  } catch (error) {
    throw ApiError.fromThrown(error);
  }
  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      // Not a problem document (a proxy error page): the status alone says what went wrong.
      body = undefined;
    }
    throw ApiError.fromProblem(response.status, body);
  }
  return { blob: await response.blob(), fileName: fileNameOf(response, fallbackName) };
}

/** Downloads a file through the dashboard server and hands it to the browser; the object URL is revoked at once. */
export async function downloadThroughBff(path: string, fallbackName: string): Promise<void> {
  const { blob, fileName } = await fetchThroughBff(path, fallbackName);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    // The click has started the download; the browser keeps its own copy of the data.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
