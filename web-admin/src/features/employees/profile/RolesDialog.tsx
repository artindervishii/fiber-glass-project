'use client';

import { useQueryClient } from '@tanstack/react-query';
import { UserCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox } from '@/components/form/Choice';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { type Employee, employeeKeys, useAssignRoles, useRoles } from '../api';
import { useRoleName } from '../useEmployeeText';

/**
 * Mounted only while open, so each opening starts from the employee's current roles.
 *
 * Change roles: the full set of roles for the employee's account. The backend refuses what the signed-in account
 * may not grant (only a super administrator grants Administrator) and a stale version.
 */
export function RolesDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('employees.roles');
  const roleName = useRoleName();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const roles = useRoles(open);
  const assign = useAssignRoles(employee.id);
  const [selected, setSelected] = useState<string[]>(employee.roles);
  const [stale, setStale] = useState(false);

  const unchanged =
    selected.length === employee.roles.length && selected.every((code) => employee.roles.includes(code));

  return (
    <>
      <ConfirmDialog
        open={open && !stale}
        onOpenChange={onOpenChange}
        icon={<UserCog strokeWidth={1.75} />}
        title={t('title', { name: employee.displayName })}
        confirmLabel={t('save')}
        pending={assign.isPending}
        onConfirm={() => {
          if (selected.length === 0) return;
          if (unchanged) {
            onOpenChange(false);
            return;
          }
          assign.mutate(
            { roles: selected, version: employee.version },
            {
              onSuccess: () => {
                notify.success(t('saved', { name: employee.displayName }));
                onOpenChange(false);
              },
              onError: (error) => {
                if (error instanceof ApiError && error.isConflict) setStale(true);
              },
            },
          );
        }}
      >
        <div className="flex flex-col gap-16">
          <p>{t('body')}</p>
          {roles.isPending ? (
            <div className="flex flex-col gap-8">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : roles.isError ? (
            <Banner tone="danger" title={t('loadFailed')}>
              {errorMessage(roles.error)}
            </Banner>
          ) : (
            <fieldset className="flex flex-col gap-12">
              <legend className="sr-only">{t('legend')}</legend>
              {roles.data.map((role) => (
                <Checkbox
                  key={role.code}
                  checked={selected.includes(role.code)}
                  onCheckedChange={(checked) =>
                    setSelected((current) =>
                      checked ? [...current, role.code] : current.filter((code) => code !== role.code),
                    )
                  }
                  label={
                    <span className="flex flex-col">
                      <span>{roleName(role)}</span>
                      {/* Built-in roles are named in the reading language; only custom ones carry their own text. */}
                      {!role.system && role.description ? (
                        <span className="fga-caption text-admin-text-tertiary">{role.description}</span>
                      ) : null}
                    </span>
                  }
                />
              ))}
            </fieldset>
          )}
          {selected.length === 0 ? (
            <p className="fga-caption text-status-danger-text">{t('atLeastOne')}</p>
          ) : null}
          {assign.isError && !(assign.error instanceof ApiError && assign.error.isConflict) ? (
            <Banner tone="danger" title={t('failed')}>
              {errorMessage(assign.error)}
            </Banner>
          ) : null}
        </div>
      </ConfirmDialog>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        onReload={() => {
          setStale(false);
          onOpenChange(false);
          void queryClient.invalidateQueries({ queryKey: employeeKeys.detail(employee.id) });
        }}
      />
    </>
  );
}
