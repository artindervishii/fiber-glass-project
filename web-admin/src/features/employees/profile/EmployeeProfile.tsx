'use client';

import { KeyRound, Lock, Pencil, UserCheck, UserRoundX, UserX } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { todayIn } from '@/components/date/dates';
import { ConnectionBanner } from '@/components/feedback/ConnectionBanner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/States';
import { StatusBadge, StatusMark } from '@/components/feedback/StatusBadge';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { PageBody } from '@/components/navigation/PageHeader';
import { TabLinks } from '@/components/navigation/Tabs';
import { PageCrumbs, PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useCan } from '@/lib/auth/AccessProvider';
import { recordRoutes } from '@/lib/routes/records';
import { useTeamOptions } from '../../teams/api';
import { useEmployeeWeek } from '../../working-hours/api';
import { useClockTime } from '../../working-hours/format';
import { ActivateDialog, DeactivateDialog, ResetPasswordDialog } from '../AccountDialogs';
import { type Employee, useEmployee, usePendingCorrections } from '../api';
import { EditEmployeeDrawer } from './EditEmployeeDrawer';
import { ProfileProvider } from './ProfileContext';
import { activeProfileTab, PROFILE_TABS, type ProfileTab, profileTabHref, TAB_PERMISSIONS } from './tabs';

/** The status shown next to an employee's name: inactive, invited (waiting for activation) or active. */
export function employeeStatus(
  employee: Pick<Employee, 'active' | 'account'>,
): 'ACTIVE' | 'INACTIVE' | 'INVITED' {
  if (!employee.active) return 'INACTIVE';
  if (employee.account?.setupState === 'INVITATION_PENDING') return 'INVITED';
  return 'ACTIVE';
}

/** The employee profile (04): header, tabs and the tab's page. Loads the employee once for every tab. */
export function EmployeeProfile({ employeeId, children }: { employeeId: string; children: ReactNode }) {
  const t = useTranslations('employees.profile');
  const tNav = useTranslations('shell.nav');
  const query = useEmployee(employeeId);
  const [editing, setEditing] = useState(false);
  const [editKey, setEditKey] = useState(0);
  const value = useMemo(
    () =>
      query.data
        ? {
            employee: query.data,
            openEdit: () => {
              setEditKey((key) => key + 1);
              setEditing(true);
            },
          }
        : null,
    [query.data],
  );

  if (query.isPending) return <ProfileSkeleton />;
  if (query.isError || !value) {
    const error = query.error;
    if (error instanceof ApiError && error.status === 403) {
      return (
        <PageBody>
          <PermissionDenied area={tNav('employees')}>{t('denied')}</PermissionDenied>
        </PageBody>
      );
    }
    if (error instanceof ApiError && error.code === 'NOT_FOUND') {
      return (
        <PageBody>
          <EmptyState
            icon={<UserRoundX strokeWidth={1.75} />}
            title={t('notFoundTitle')}
            actions={
              <Button asChild>
                <Link href="/employees">{t('backToList')}</Link>
              </Button>
            }
          >
            {t('notFoundBody')}
          </EmptyState>
        </PageBody>
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={error}
          title={t('loadFailed')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </PageBody>
    );
  }

  return (
    <PageBody>
      <ProfileProvider value={value}>
        <ProfileHeader employee={value.employee} onEdit={value.openEdit} />
        <ProfileTabs employee={value.employee} />
        {children}
        <EditEmployeeDrawer
          key={editKey}
          employee={value.employee}
          open={editing}
          onOpenChange={setEditing}
        />
      </ProfileProvider>
    </PageBody>
  );
}

function ProfileHeader({ employee, onEdit }: { employee: Employee; onEdit: () => void }) {
  const t = useTranslations('employees.profile');
  const tNav = useTranslations('shell.nav');
  const tTabs = useTranslations('employees.profile.tabs');
  const pathname = usePathname();
  const active = activeProfileTab(pathname, employee.id);
  const can = useCan();
  const clock = useClockTime();
  const teams = useTeamOptions(Boolean(employee.team));
  const canHours = can('timesheets.read', 'TEAM');
  const week = useEmployeeWeek(employee.id, todayIn(employee.timeZone), canHours);
  const today = week.data?.days.find((day) => day.kind === 'TODAY');
  const [dialog, setDialog] = useState<'deactivate' | 'activate' | 'password'>();
  const manage = can('employees.manage');
  const status = employeeStatus(employee);
  const supervisors = teams.data
    ?.find((team) => team.id === employee.team?.id)
    ?.supervisors.filter((s) => s.id !== employee.id)
    .map((s) => s.displayName)
    .join(', ');

  const employees = { label: tNav('employees'), href: '/employees' as const };
  const crumbs =
    active === 'overview'
      ? [employees, { label: employee.displayName }]
      : [
          employees,
          { label: employee.displayName, href: recordRoutes.employee(employee.id) },
          { label: tTabs(active) },
        ];

  return (
    <>
      <header className="flex flex-col gap-8">
        <Breadcrumbs crumbs={crumbs} />
        <div className="flex flex-wrap items-start justify-between gap-x-24 gap-y-16">
          <div className="flex min-w-0 items-center gap-16">
            <Avatar name={employee.displayName} size="large" className="size-56 fga-heading-section" />
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex min-w-0 flex-wrap items-center gap-8">
                <h1 className="min-w-0 fga-heading-page text-text-primary">{employee.displayName}</h1>
                <StatusBadge status={status} />
                {today?.inProgress && today.firstStartAt ? (
                  <StatusMark tone="success">
                    {t('workingSince', { time: clock(today.firstStartAt, employee.timeZone) })}
                  </StatusMark>
                ) : null}
                {employee.account?.lockedUntil ? (
                  <StatusMark tone="warning" icon={Lock}>
                    {t('signInLocked')}
                  </StatusMark>
                ) : null}
              </div>
              <p className="flex flex-wrap items-center gap-x-6 fga-body-default text-admin-text-tertiary">
                <span className="tabular-nums">{employee.employeeNumber}</span>
                {employee.jobTitle ? <Dot>{employee.jobTitle}</Dot> : null}
                {employee.team ? (
                  <Dot>
                    <Link
                      href={recordRoutes.team(employee.team.id)}
                      className="rounded-control text-text-accent outline-none hover:underline focus-visible:shadow-focus-ring"
                    >
                      {employee.team.name}
                    </Link>
                  </Dot>
                ) : null}
                {supervisors ? <Dot>{t('reportsTo', { name: supervisors })}</Dot> : null}
              </p>
            </div>
          </div>
          {manage ? (
            <div className="flex flex-wrap items-center gap-8">
              <Button size="large" icon={<Pencil strokeWidth={1.75} />} onClick={onEdit}>
                {t('edit')}
              </Button>
              {/* Before the employee has their own password, the account card offers a new temporary one. */}
              {employee.active && employee.account?.setupState === 'ACTIVE' ? (
                <Button
                  size="large"
                  icon={<KeyRound strokeWidth={1.75} />}
                  onClick={() => setDialog('password')}
                >
                  {t('resetPassword')}
                </Button>
              ) : null}
              {employee.active ? (
                <Button
                  size="large"
                  variant="destructive"
                  icon={<UserX strokeWidth={1.75} />}
                  onClick={() => setDialog('deactivate')}
                >
                  {t('deactivate')}
                </Button>
              ) : (
                <Button
                  size="large"
                  variant="primary"
                  icon={<UserCheck strokeWidth={1.75} />}
                  onClick={() => setDialog('activate')}
                >
                  {t('activate')}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </header>
      <ConnectionBanner />
      {manage ? (
        <>
          <DeactivateDialog
            employeeId={employee.id}
            open={dialog === 'deactivate'}
            onOpenChange={(open) => setDialog(open ? 'deactivate' : undefined)}
          />
          <ActivateDialog
            employee={employee}
            setupState={employee.account?.setupState}
            open={dialog === 'activate'}
            onOpenChange={(open) => setDialog(open ? 'activate' : undefined)}
          />
          <ResetPasswordDialog
            employee={employee}
            open={dialog === 'password'}
            onOpenChange={(open) => setDialog(open ? 'password' : undefined)}
          />
        </>
      ) : null}
    </>
  );
}

function Dot({ children }: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden>·</span>
      <span className="min-w-0">{children}</span>
    </>
  );
}

function ProfileTabs({ employee }: { employee: Employee }) {
  const t = useTranslations('employees.profile');
  const tTabs = useTranslations('employees.profile.tabs');
  const pathname = usePathname();
  const can = useCan();
  const visible = PROFILE_TABS.filter((tab) => {
    const needs = TAB_PERMISSIONS[tab];
    return needs.length === 0 || needs.some((code) => can(code, 'TEAM'));
  });
  const pending = usePendingCorrections(employee.id, visible.includes('corrections'));
  const active = activeProfileTab(pathname, employee.id);
  const crumbs =
    active === 'overview'
      ? [{ label: employee.displayName }]
      : [{ label: employee.displayName, href: recordRoutes.employee(employee.id) }, { label: tTabs(active) }];

  return (
    <>
      <PageCrumbs crumbs={crumbs} title={employee.displayName} />
      <TabLinks
        aria-label={t('tabsLabel')}
        items={visible.map((tab: ProfileTab) => ({
          href: profileTabHref(employee.id, tab),
          label: tTabs(tab),
          active: tab === active,
          count: tab === 'corrections' ? pending.data?.totalItems || undefined : undefined,
        }))}
      />
    </>
  );
}

function ProfileSkeleton() {
  const t = useTranslations('common');
  return (
    <PageBody>
      <div role="status" aria-label={t('loading')} className="flex flex-col gap-24">
        <div className="flex items-center gap-16">
          <Skeleton round className="size-56" />
          <div className="flex flex-1 flex-col gap-8">
            <Skeleton className="h-28 w-1/3" />
            <Skeleton className="h-16 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-40 w-full" />
        <div className="grid gap-card-gap desktop:grid-cols-[minmax(0,1fr)_var(--container-panel)]">
          <Skeleton className="h-120 w-full" />
          <Skeleton className="h-120 w-full" />
        </div>
      </div>
    </PageBody>
  );
}
