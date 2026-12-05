'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/button/Button';
import { Avatar } from '@/components/data/Avatar';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { Skeleton } from '@/components/feedback/Skeleton';
import { ErrorState } from '@/components/feedback/States';
import { Badge } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { Checkbox } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { Input } from '@/components/form/Input';
import { Select } from '@/components/form/Select';
import { Textarea } from '@/components/form/Textarea';
import { ConfirmDialog, Dialog } from '@/components/overlay/Dialog';
import { useRoleDescription } from '@/features/employees/useEmployeeText';
import { isBuiltInRole, ROLE_ORDER } from '@/features/shell/account';
import { ApiError } from '@/lib/api/errors';
import { applyFieldErrors, useErrorMessage, useFieldErrorMessage } from '@/lib/api/messages';
import { useAccess, useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import {
  type Permission,
  type Role,
  useCreateRole,
  useDeleteRole,
  usePermissions,
  useRoles,
  useRoleUserCounts,
  useRoleUsers,
  useUpdateRole,
} from './api';
import {
  type AreaDef,
  type CellDef,
  type CellValue,
  changeCount,
  cellValue,
  isScoped,
  MATRIX_ACTIONS,
  matrixCodes,
  type Scope,
  scopesFor,
  setCell,
  visibleAreas,
} from './permissionMatrix';
import { SettingsSectionHeader } from './SettingsUi';

const SUPER_ADMIN = 'SUPER_ADMIN';

function useRoleName(): (role: Pick<Role, 'code' | 'name' | 'system'>) => string {
  const t = useTranslations('shell.roles');
  return (role) => (role.system && isBuiltInRole(role.code) ? t(role.code) : role.name);
}

/** Built-in roles first, most privileged first, then the company's own roles by name. */
function byPrivilege(roles: Role[]): Role[] {
  const rank = (role: Role) => {
    const index = (ROLE_ORDER as readonly string[]).indexOf(role.code);
    return role.system && index >= 0 ? index : ROLE_ORDER.length;
  };
  return [...roles].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Settings · Roles and permissions: the roles, and what each may see and do as a matrix of areas. */
export function RolesSection() {
  const t = useTranslations('settings.roles');
  const roles = useRoles();
  const permissions = usePermissions();
  const [selectedId, setSelectedId] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  // Users per role come from the employee list, so they show only to whoever may list every employee.
  const showUsers = useCan()('employees.read', 'ALL');
  const userCounts = useRoleUserCounts(
    useMemo(() => roles.data?.map((role) => role.code) ?? [], [roles.data]),
    showUsers,
  );

  const header = <SettingsSectionHeader title={t('title')} description={t('description')} />;
  if (roles.isPending || permissions.isPending) {
    return (
      <div className="flex flex-col gap-16">
        {header}
        <div className="flex flex-col gap-16 desktop:flex-row desktop:items-start">
          <Skeleton className="h-120 w-full desktop:w-roles-list" />
          <Skeleton className="h-120 min-w-0 flex-1" />
        </div>
      </div>
    );
  }
  if (roles.isError || permissions.isError) {
    const error = roles.error ?? permissions.error;
    return (
      <div className="flex flex-col gap-16">
        {header}
        <Card>
          <ErrorState
            error={error}
            title={t('loadFailed')}
            onRetry={() => {
              void roles.refetch();
              void permissions.refetch();
            }}
            retrying={roles.isFetching || permissions.isFetching}
          />
        </Card>
      </div>
    );
  }

  const ordered = byPrivilege(roles.data);
  const selected = ordered.find((role) => role.id === selectedId) ?? ordered[0];
  return (
    <div className="flex flex-col gap-16">
      {header}
      <div className="flex flex-col gap-16 desktop:flex-row desktop:items-start">
        <div className="flex w-full shrink-0 flex-col gap-16 desktop:w-roles-list">
          <RoleList
            roles={ordered}
            selected={selected}
            userCounts={userCounts}
            disabled={editing}
            onSelect={(role) => setSelectedId(role.id)}
            onNew={() => setCreating(true)}
          />
          {selected && showUsers ? <RoleUsers role={selected} /> : null}
        </div>
        {selected ? (
          <RoleDetail
            key={`${selected.id}:${selected.version}`}
            role={selected}
            userCount={userCounts[selected.code]}
            permissions={permissions.data}
            editing={editing}
            onEditingChange={setEditing}
            onDeleted={() => setSelectedId(undefined)}
          />
        ) : null}
      </div>
      <NewRoleDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(role) => {
          setSelectedId(role.id);
          setEditing(true);
        }}
      />
    </div>
  );
}

function RoleList({
  roles,
  selected,
  userCounts,
  disabled,
  onSelect,
  onNew,
}: {
  roles: Role[];
  selected?: Role;
  userCounts: Record<string, number>;
  disabled: boolean;
  onSelect: (role: Role) => void;
  onNew: () => void;
}) {
  const t = useTranslations('settings.roles');
  const roleName = useRoleName();
  const roleDescription = useRoleDescription();
  return (
    <Card
      flush
      title={t('list')}
      actions={
        <Button size="small" icon={<Plus strokeWidth={1.75} />} onClick={onNew} disabled={disabled}>
          {t('new')}
        </Button>
      }
    >
      <ul aria-label={t('list')} className="flex flex-col divide-y divide-admin-border-default">
        {roles.map((role) => {
          const active = role.id === selected?.id;
          const users = userCounts[role.code];
          return (
            <li key={role.id}>
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                disabled={disabled && !active}
                onClick={() => onSelect(role)}
                className={cn(
                  'flex w-full items-center gap-8 px-16 py-8 text-left outline-none',
                  'hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring disabled:cursor-not-allowed disabled:opacity-60',
                  active && 'bg-accent-subtle hover:bg-accent-subtle',
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate fga-body-strong text-text-primary">{roleName(role)}</span>
                  <span className="truncate fga-caption text-admin-text-tertiary">
                    {roleDescription(role) ?? t('permissionCount', { count: role.permissions.length })}
                  </span>
                </span>
                {role.system ? (
                  <Badge tone="neutral" dot={false}>
                    {t('system')}
                  </Badge>
                ) : null}
                {users === undefined ? null : (
                  <span className="shrink-0 fga-body-default text-admin-text-secondary tabular-nums">
                    <span aria-hidden>{users}</span>
                    <span className="sr-only">{t('userCount', { count: users })}</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** The first active users holding the role, by last name, each linking to the employee. */
function RoleUsers({ role }: { role: Role }) {
  const t = useTranslations('settings.roles.users');
  const users = useRoleUsers(role.code, true);
  const shown = users.data?.items.length ?? 0;
  return (
    <Card flush title={t('title')}>
      {users.isPending ? (
        <div className="flex flex-col gap-12 p-16" aria-busy>
          <Skeleton className="h-16 w-2/3" />
          <Skeleton className="h-16 w-1/2" />
        </div>
      ) : users.isError ? (
        <ErrorState
          error={users.error}
          title={t('loadFailed')}
          onRetry={() => void users.refetch()}
          retrying={users.isFetching}
        />
      ) : users.data.items.length === 0 ? (
        <p className="px-16 py-12 fga-body-default text-admin-text-secondary">{t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-admin-border-default">
          {users.data.items.map((user) => (
            <li key={user.id}>
              <Link
                href={recordRoutes.employee(user.id)}
                className="flex items-center gap-12 px-16 py-8 outline-none hover:bg-admin-surface-subtle focus-visible:shadow-focus-ring"
              >
                <Avatar name={user.displayName} size="medium" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate fga-body-default text-text-primary">{user.displayName}</span>
                  <span className="truncate fga-caption text-admin-text-tertiary">
                    {user.team?.name ?? user.jobTitle ?? user.employeeNumber}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {users.data.totalItems > shown ? (
            <li className="px-16 py-8 fga-caption text-admin-text-tertiary">
              {t('shown', { shown, total: users.data.totalItems })}
            </li>
          ) : null}
        </ul>
      )}
    </Card>
  );
}

/** Wider scopes read stronger: grey, navy tint, navy tint with a border. */
const PILL: Record<Scope, string> = {
  SELF: 'border-transparent bg-status-neutral-subtle text-admin-text-secondary',
  TEAM: 'border-transparent bg-accent-subtle text-admin-accent-strong',
  ALL: 'border-admin-accent-border bg-accent-subtle text-admin-accent-strong',
};

function ScopePill({ value }: { value: CellValue }) {
  const t = useTranslations('settings.roles.scopes');
  if (value === 'NONE') {
    return <span className="fga-body-default text-admin-text-tertiary">{t('NONE')}</span>;
  }
  return (
    <span className={cn('inline-flex h-20 items-center rounded-control border px-6 fga-label', PILL[value])}>
      {t(value)}
    </span>
  );
}

function RoleDetail({
  role,
  userCount,
  permissions,
  editing,
  onEditingChange,
  onDeleted,
}: {
  role: Role;
  /** Active users with the role; absent while loading or when the viewer may not list employees. */
  userCount?: number;
  permissions: Permission[];
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('settings.roles');
  const tCommon = useTranslations('common.actions');
  const errorMessage = useErrorMessage();
  const roleName = useRoleName();
  const router = useRouter();
  const access = useAccess();
  const update = useUpdateRole();
  const roles = useRoles();
  const [granted, setGranted] = useState(() => new Set(role.permissions));
  const [conflict, setConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const available = useMemo(() => new Set(permissions.map((p) => p.code)), [permissions]);
  const areas = useMemo(() => visibleAreas(available), [available]);
  const others = useMemo(() => {
    const covered = matrixCodes(available);
    return permissions.filter((p) => !covered.has(p.code));
  }, [permissions, available]);
  const original = useMemo(() => new Set(role.permissions), [role.permissions]);
  const changes = changeCount(
    original,
    granted,
    others.map((p) => p.code),
  );
  const locked = role.system && role.code === SUPER_ADMIN;
  const name = roleName(role);

  function cancel() {
    setGranted(new Set(role.permissions));
    onEditingChange(false);
  }

  function save() {
    update.mutate(
      { role, permissions: [...granted].sort() },
      {
        onSuccess: () => {
          notify.success(t('saved', { name }));
          onEditingChange(false);
          // The signed-in account may hold this role: load its permissions again.
          router.refresh();
        },
        onError: (thrown) => {
          const error = ApiError.fromThrown(thrown);
          if (error.isConflict) setConflict(true);
          else notify.error(t('saveFailed', { reason: errorMessage(error) }));
        },
      },
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-16">
      {editing && changes > 0 ? (
        <Banner tone="warning" title={t('unsaved', { count: changes })}>
          {access.roles.includes(role.code) ? t('ownAccount') : t('unsavedBody')}
        </Banner>
      ) : null}
      <Card
        flush
        title={editing ? t('editing', { name }) : name}
        description={
          userCount === undefined
            ? t('permissionCount', { count: granted.size })
            : `${t('userCount', { count: userCount })} · ${t('permissionCount', { count: granted.size })}`
        }
        actions={
          locked ? null : editing ? (
            <>
              <Button variant="ghost" onClick={cancel} disabled={update.isPending}>
                {tCommon('cancel')}
              </Button>
              <Button variant="primary" onClick={save} loading={update.isPending} disabled={changes === 0}>
                {t('saveRole')}
              </Button>
            </>
          ) : (
            <>
              {!role.system ? (
                <Button
                  variant="ghost"
                  icon={<Trash2 strokeWidth={1.75} />}
                  onClick={() => setDeleting(true)}
                >
                  {t('delete')}
                </Button>
              ) : null}
              <Button icon={<Pencil strokeWidth={1.75} />} onClick={() => onEditingChange(true)}>
                {t('editPermissions')}
              </Button>
            </>
          )
        }
      >
        {locked ? (
          <p className="flex items-center gap-8 border-b border-admin-border-default bg-admin-surface-subtle px-16 py-8 fga-body-default text-admin-text-secondary">
            <Lock aria-hidden className="size-16 shrink-0" strokeWidth={1.75} />
            {t('superAdmin')}
          </p>
        ) : null}
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-max border-collapse">
            <thead>
              <tr className="h-table-row-compact border-b border-admin-border-default bg-admin-surface-subtle">
                <th scope="col" className="px-16 text-left fga-label text-admin-text-tertiary">
                  {t('columns.area')}
                </th>
                {MATRIX_ACTIONS.map((action) => (
                  <th
                    key={action}
                    scope="col"
                    className="px-12 text-center fga-label text-admin-text-tertiary"
                  >
                    {t(`columns.${action}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {areas.map((area) => (
                <AreaRow
                  key={area.key}
                  area={area}
                  granted={granted}
                  available={available}
                  editing={editing}
                  disabled={update.isPending}
                  onChange={(cell, value) => setGranted((current) => setCell(current, cell, value))}
                />
              ))}
            </tbody>
          </table>
        </div>
        {others.length > 0 ? (
          <div className="flex flex-col gap-8 border-t border-admin-border-default px-16 py-12">
            <p className="fga-label text-admin-text-tertiary">{t('areas.other')}</p>
            {others.map((permission) =>
              editing ? (
                <Checkbox
                  key={permission.code}
                  checked={granted.has(permission.code)}
                  disabled={update.isPending}
                  onCheckedChange={(checked) =>
                    setGranted((current) =>
                      setCell(current, { code: permission.code, reach: 'ALL' }, checked ? 'ALL' : 'NONE'),
                    )
                  }
                  label={permission.description}
                />
              ) : (
                <p
                  key={permission.code}
                  className="flex items-center gap-8 fga-body-default text-text-primary"
                >
                  <ScopePill value={granted.has(permission.code) ? 'ALL' : 'NONE'} />
                  {permission.description}
                </p>
              ),
            )}
          </div>
        ) : null}
        <ScopeLegend />
      </Card>
      <RecordChangedDialog
        open={conflict}
        onOpenChange={setConflict}
        reloading={roles.isFetching}
        onReload={() =>
          void roles.refetch().then(() => {
            setConflict(false);
            onEditingChange(false);
          })
        }
      />
      <DeleteRole role={role} name={name} open={deleting} onOpenChange={setDeleting} onDeleted={onDeleted} />
    </div>
  );
}

function AreaRow({
  area,
  granted,
  available,
  editing,
  disabled,
  onChange,
}: {
  area: AreaDef;
  granted: ReadonlySet<string>;
  available: ReadonlySet<string>;
  editing: boolean;
  disabled: boolean;
  onChange: (cell: CellDef, value: CellValue) => void;
}) {
  const t = useTranslations('settings.roles');
  const areaName = t(`areas.${area.key}`);
  return (
    <tr className="h-table-row-compact border-b border-admin-border-default last:border-b-0">
      <th scope="row" className="px-16 text-left fga-body-default font-normal text-text-primary">
        <span className="inline-flex items-center gap-6">
          {areaName}
          {area.sensitive ? (
            <ShieldAlert
              aria-label={t('sensitive')}
              className="size-16 text-admin-text-tertiary"
              strokeWidth={1.75}
            />
          ) : null}
        </span>
      </th>
      {MATRIX_ACTIONS.map((action) => {
        const cell = area.cells[action];
        const offered =
          cell && (isScoped(cell) ? scopesFor(cell.base, available).length > 0 : available.has(cell.code));
        return (
          <td key={action} className="px-12 text-center">
            {!cell || !offered ? null : editing ? (
              <CellEditor
                cell={cell}
                value={cellValue(cell, granted)}
                available={available}
                disabled={disabled}
                label={t('cellLabel', { area: areaName, action: t(`columns.${action}`) })}
                onChange={(value) => onChange(cell, value)}
              />
            ) : (
              <ScopePill value={cellValue(cell, granted)} />
            )}
          </td>
        );
      })}
    </tr>
  );
}

function CellEditor({
  cell,
  value,
  available,
  disabled,
  label,
  onChange,
}: {
  cell: CellDef;
  value: CellValue;
  available: ReadonlySet<string>;
  disabled: boolean;
  label: string;
  onChange: (value: CellValue) => void;
}) {
  const t = useTranslations('settings.roles');
  if (!isScoped(cell)) {
    return (
      <span className="inline-flex items-center gap-6">
        <Checkbox
          checked={value !== 'NONE'}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked ? cell.reach : 'NONE')}
          aria-label={label}
        />
        <span className="fga-label text-admin-text-tertiary">{t(`scopes.${cell.reach}`)}</span>
      </span>
    );
  }
  const options = [
    { value: 'NONE' as const, label: t('scopeOptions.NONE') },
    ...scopesFor(cell.base, available).map((scope) => ({ value: scope, label: t(`scopeOptions.${scope}`) })),
  ];
  return (
    <Select<CellValue>
      value={value}
      onValueChange={onChange}
      options={options}
      valueLabel={t(`scopes.${value}`)}
      size="filter"
      disabled={disabled}
      aria-label={label}
      className="mx-auto w-auto"
    />
  );
}

function ScopeLegend() {
  const t = useTranslations('settings.roles');
  return (
    <div className="flex flex-wrap items-center gap-x-16 gap-y-8 border-t border-admin-border-default px-16 py-12">
      {(['SELF', 'TEAM', 'ALL'] as const).map((scope) => (
        <span key={scope} className="inline-flex items-center gap-6 fga-caption text-admin-text-tertiary">
          <ScopePill value={scope} />
          {t(`legend.${scope}`)}
        </span>
      ))}
      <span className="inline-flex items-center gap-6 fga-caption text-admin-text-tertiary">
        <ShieldAlert aria-hidden className="size-16" strokeWidth={1.75} />
        {t('sensitive')}
      </span>
    </div>
  );
}

function DeleteRole({
  role,
  name,
  open,
  onOpenChange,
  onDeleted,
}: {
  role: Role;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('settings.roles');
  const errorMessage = useErrorMessage();
  const remove = useDeleteRole();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      tone="danger"
      icon={<Trash2 strokeWidth={1.75} />}
      title={t('deleteTitle', { name })}
      confirmLabel={t('delete')}
      confirmVariant="danger"
      pending={remove.isPending}
      onConfirm={() =>
        remove.mutate(role, {
          onSuccess: () => {
            notify.success(t('deleted', { name }));
            onOpenChange(false);
            onDeleted();
          },
          onError: (thrown) => {
            const error = ApiError.fromThrown(thrown);
            notify.error(
              error.isConflict ? t('deleteInUse') : t('deleteFailed', { reason: errorMessage(error) }),
            );
          },
        })
      }
    >
      {t('deleteBody')}
    </ConfirmDialog>
  );
}

const NEW_ROLE_FORM = 'new-role-form';

function NewRoleDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (role: Role) => void;
}) {
  const t = useTranslations('settings.roles.dialog');
  const tCommon = useTranslations('common.actions');
  const create = useCreateRole();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      subtitle={t('subtitle')}
      busy={create.isPending}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} disabled={create.isPending}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" form={NEW_ROLE_FORM} variant="primary" loading={create.isPending}>
            {t('create')}
          </Button>
        </>
      }
    >
      {open ? (
        <NewRoleForm
          create={create}
          onDone={(role) => {
            onOpenChange(false);
            onCreated(role);
          }}
        />
      ) : null}
    </Dialog>
  );
}

function NewRoleForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateRole>;
  onDone: (role: Role) => void;
}) {
  const t = useTranslations('settings.roles.dialog');
  const tValidation = useTranslations('settings.validation');
  const errorMessage = useErrorMessage();
  const fieldMessage = useFieldErrorMessage();
  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, tValidation('required'))
          .max(100, tValidation('tooLong', { max: 100 })),
        code: z
          .string()
          .trim()
          .min(1, tValidation('required'))
          .max(50, tValidation('tooLong', { max: 50 }))
          .regex(/^[A-Z][A-Z0-9_]*$/, t('codeInvalid')),
        description: z
          .string()
          .trim()
          .max(500, tValidation('tooLong', { max: 500 })),
      }),
    [t, tValidation],
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', code: '', description: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(
      {
        code: values.code,
        name: values.name,
        description: values.description === '' ? undefined : values.description,
        permissions: [],
      },
      {
        onSuccess: (role) => {
          notify.success(t('created', { name: role.name }));
          onDone(role);
        },
        onError: (thrown) => {
          const error = ApiError.fromThrown(thrown);
          if (error.isConflict) {
            form.setError('code', { type: 'server', message: t('codeTaken') });
            return;
          }
          if (
            error.code === 'VALIDATION_FAILED' &&
            applyFieldErrors(error, form.setError, fieldMessage, ['name', 'code', 'description'])
          ) {
            return;
          }
          notify.error(t('failed', { reason: errorMessage(error) }));
        },
      },
    ),
  );

  return (
    <form
      id={NEW_ROLE_FORM}
      noValidate
      onSubmit={(event) => void onSubmit(event)}
      className="flex flex-col gap-16"
    >
      <fieldset disabled={create.isPending} className="flex min-w-0 flex-col gap-16">
        <Field label={t('name')} error={errors.name?.message}>
          <Input {...form.register('name')} autoFocus />
        </Field>
        <Field label={t('code')} hint={t('codeHint')} error={errors.code?.message}>
          <Input
            {...form.register('code', {
              setValueAs: (value: string) => value.toUpperCase(),
            })}
            autoCapitalize="characters"
            spellCheck={false}
          />
        </Field>
        <Field label={t('description')} optional error={errors.description?.message}>
          <Textarea {...form.register('description')} rows={2} />
        </Field>
      </fieldset>
    </form>
  );
}
