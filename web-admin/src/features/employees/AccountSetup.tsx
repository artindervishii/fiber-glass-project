'use client';

import {
  Check,
  CircleX,
  Copy,
  KeyRound,
  Link2,
  type LucideIcon,
  Mail,
  MailX,
  TriangleAlert,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/button/Button';
import { Spinner } from '@/components/button/Spinner';
import { type StatusTone, StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { RadioGroup } from '@/components/form/Choice';
import { Field } from '@/components/form/Field';
import { PasswordInput } from '@/components/form/Input';
import { cn } from '@/lib/cn';
import type { DeliveryStatus, SetupState } from './api';

/*
 * How far an account is set up, and what became of its welcome email. Not drawn: built from the status marks
 * (a dot or icon plus a label, never colour alone).
 */

const SETUP_STYLES: Record<SetupState, { tone: StatusTone; icon?: LucideIcon }> = {
  ACTIVE: { tone: 'success' },
  INVITATION_PENDING: { tone: 'info', icon: Mail },
  INVITATION_EXPIRED: { tone: 'warning', icon: TriangleAlert },
  TEMPORARY_PASSWORD: { tone: 'info', icon: KeyRound },
  TEMPORARY_PASSWORD_EXPIRED: { tone: 'warning', icon: TriangleAlert },
};

/** "Invited", "Temporary password expired"…: the account's setup state as a status mark. */
export function SetupStateMark({ state, className }: { state: SetupState; className?: string }) {
  const t = useTranslations('employees.setupState');
  const style = SETUP_STYLES[state];
  return (
    <StatusMark tone={style.tone} icon={style.icon} className={className}>
      {t(state)}
    </StatusMark>
  );
}

const DELIVERY_STYLES: Record<Exclude<DeliveryStatus, 'PENDING'>, { tone: StatusTone; icon: LucideIcon }> = {
  SENT: { tone: 'success', icon: Check },
  FAILED: { tone: 'danger', icon: CircleX },
  NOT_SENT: { tone: 'warning', icon: MailX },
  MANUAL: { tone: 'neutral', icon: Link2 },
};

/** The welcome email: sending (with a spinner while the backend still tries), sent, couldn't send… */
export function DeliveryMark({ status }: { status: DeliveryStatus }) {
  const t = useTranslations('employees.delivery');
  if (status === 'PENDING') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-6 fga-body-default whitespace-nowrap text-text-primary"
      >
        <Spinner className="size-12 text-admin-text-tertiary" />
        {t('PENDING')}
      </span>
    );
  }
  const style = DELIVERY_STYLES[status];
  return (
    <StatusMark tone={style.tone} icon={style.icon}>
      {t(status)}
    </StatusMark>
  );
}

/** The email could not leave: the backend gave up (FAILED) or has no mail server configured (NOT_SENT). */
export function deliveryFailed(status: DeliveryStatus | undefined): boolean {
  return status === 'FAILED' || status === 'NOT_SENT';
}

export type PasswordMode = 'GENERATE' | 'MANUAL';

/**
 * Generate a temporary password or set it oneself. The own one is typed once, with the company's rules as the
 * hint; the backend checks it again (too short, too long, easy to guess).
 */
export function TemporaryPasswordChoice({
  mode,
  onModeChange,
  password,
  onPasswordChange,
  hint,
  error,
  disabled = false,
}: {
  mode: PasswordMode;
  onModeChange: (mode: PasswordMode) => void;
  password: string;
  onPasswordChange: (password: string) => void;
  hint: string;
  error?: string;
  disabled?: boolean;
}) {
  const t = useTranslations('employees.temporaryPassword');
  return (
    <div className="flex flex-col gap-12">
      <RadioGroup<PasswordMode>
        aria-label={t('choice')}
        value={mode}
        onValueChange={onModeChange}
        options={[
          { value: 'GENERATE', label: t('generate'), description: t('generateHint'), disabled },
          { value: 'MANUAL', label: t('manual'), description: t('manualHint'), disabled },
        ]}
      />
      {mode === 'MANUAL' ? (
        <Field label={t('label')} hint={hint} error={error}>
          <PasswordInput
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            // Not the administrator's own password: keep password managers from saving or filling it.
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
            disabled={disabled}
          />
        </Field>
      ) : null}
    </div>
  );
}

/**
 * A password or an activation link, shown once: it lives only in the state of the view that shows it and is gone
 * when that closes. Copy puts it on the clipboard.
 */
export function ShownOnce({
  value,
  label,
  hint,
  kind = 'password',
}: {
  value: string;
  label: string;
  hint?: string;
  kind?: 'password' | 'link';
}) {
  const t = useTranslations('employees.shownOnce');
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-8 rounded-control border border-admin-border-default bg-admin-surface-subtle px-12 py-8">
        <code
          aria-label={label}
          className={cn(
            'min-w-0 flex-1 font-mono break-all text-text-primary',
            kind === 'password' ? 'fga-body-strong tracking-wide' : 'fga-caption',
          )}
        >
          {value}
        </code>
        <Button
          size="small"
          icon={<Copy strokeWidth={1.75} />}
          onClick={() =>
            navigator.clipboard.writeText(value).then(
              () => setCopied(true),
              () => notify.error(kind === 'password' ? t('copyPasswordFailed') : t('copyLinkFailed')),
            )
          }
        >
          {copied ? t('copied') : t('copy')}
        </Button>
      </div>
      {hint ? <p className="fga-caption text-admin-text-tertiary">{hint}</p> : null}
    </div>
  );
}
