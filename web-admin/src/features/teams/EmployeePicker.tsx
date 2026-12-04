'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Avatar } from '@/components/data/Avatar';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { Checkbox } from '@/components/form/Choice';
import { SearchInput } from '@/components/form/Input';
import { useDebounced } from '@/features/search/api';
import { cn } from '@/lib/cn';
import { type EmployeeSummary, useEmployees } from '../employees/api';

/**
 * Search active employees and tick the ones to add. Each row says which team the employee is in now, because
 * joining a team moves them out of their current one.
 */
export function EmployeePicker({
  selected,
  onToggle,
  teamId,
  className,
}: {
  selected: ReadonlySet<string>;
  onToggle: (employee: EmployeeSummary, checked: boolean) => void;
  /** The team being edited: its members are labelled as already in it. */
  teamId?: string;
  className?: string;
}) {
  const t = useTranslations('teams.picker');
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 250);
  const list = useEmployees({
    page: 0,
    size: 50,
    sort: { field: 'lastName', direction: 'asc' },
    active: true,
    ...(search ? { search } : {}),
  });

  return (
    <div
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-card border border-admin-border-default',
        className,
      )}
    >
      <div className="border-b border-admin-border-default p-12">
        <SearchInput
          value={text}
          onValueChange={setText}
          aria-label={t('search')}
          placeholder={t('search')}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.isPending ? (
          <div className="flex flex-col gap-8 p-12">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-40" />
            ))}
          </div>
        ) : list.isError ? (
          <ErrorState error={list.error} title={t('failed')} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <p className="px-16 py-20 fga-body-default text-admin-text-tertiary">
            {search ? t('noMatch', { query: search }) : t('none')}
          </p>
        ) : (
          <ul className="divide-y divide-admin-border-default">
            {list.data.items.map((employee) => {
              const inThisTeam = Boolean(teamId && employee.team?.id === teamId);
              const where = inThisTeam
                ? t('inThisTeam')
                : employee.team
                  ? t('inTeam', { team: employee.team.name })
                  : t('noTeam');
              return (
                <li key={employee.id} className="flex items-center gap-12 px-12 py-8">
                  <Checkbox
                    checked={selected.has(employee.id)}
                    onCheckedChange={(checked) => onToggle(employee, checked)}
                    aria-label={employee.displayName}
                  />
                  <Avatar name={employee.displayName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate fga-body-strong text-text-primary">{employee.displayName}</p>
                    <p className="truncate fga-caption text-admin-text-tertiary">
                      {[employee.jobTitle, where].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {list.data && list.data.totalItems > list.data.items.length ? (
          <p className="border-t border-admin-border-default px-12 py-8 fga-caption text-admin-text-tertiary">
            {t('refine', { shown: list.data.items.length, total: list.data.totalItems })}
          </p>
        ) : null}
      </div>
    </div>
  );
}
