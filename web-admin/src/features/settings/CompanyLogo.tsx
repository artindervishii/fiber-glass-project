'use client';

import { Building2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { Button } from '@/components/button/Button';
import { notify } from '@/components/feedback/Toaster';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { type CompanyLogo as Logo, companyLogoUrl, useRemoveCompanyLogo, useUploadCompanyLogo } from './api';

/** The backend's limits, checked here first so a wrong file gets a clear answer without an upload. */
const MAX_BYTES = 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg'];

/**
 * The company logo (Settings · Company): PNG or JPEG, 256 to 2048 px, at most 1 MB, shown on PDF exports.
 * Uploading or removing it takes effect at once, apart from the section's Save.
 */
export function CompanyLogo({ logo, companyName }: { logo?: Logo; companyName: string }) {
  const t = useTranslations('settings.company.logo');
  const errorMessage = useErrorMessage();
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadCompanyLogo();
  const remove = useRemoveCompanyLogo();
  const busy = upload.isPending || remove.isPending;

  function failure(thrown: unknown): string {
    const error = ApiError.fromThrown(thrown);
    if (error.code === 'DOCUMENT_TOO_LARGE') return t('tooLarge');
    if (error.code === 'DOCUMENT_TYPE_NOT_ALLOWED') return t('wrongType');
    const pixels = error.fieldErrors.find((field) => field.field === 'file')?.code;
    if (pixels === 'TOO_SMALL') return t('tooFewPixels');
    if (pixels === 'TOO_LARGE') return t('tooManyPixels');
    return t('uploadFailed', { reason: errorMessage(error) });
  }

  function choose(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type)) return notify.error(t('wrongType'));
    if (file.size > MAX_BYTES) return notify.error(t('tooLarge'));
    upload.mutate(file, {
      onSuccess: () => notify.success(t('uploaded')),
      onError: (error) => notify.error(failure(error)),
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-16">
      <span className="flex aspect-square w-logo-tile shrink-0 items-center justify-center overflow-hidden rounded-dialog border border-admin-border-default bg-surface-sunken text-admin-text-tertiary [&_svg]:size-24">
        {logo ? (
          // A plain img: the logo comes through the dashboard server with the session cookie, not next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={companyLogoUrl(logo)}
            alt={t('alt', { name: companyName })}
            width={logo.width}
            height={logo.height}
            className="size-full object-contain"
          />
        ) : (
          <Building2 aria-hidden strokeWidth={1.75} />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="fga-body-default text-text-primary">
          {logo ? t('title', { name: companyName }) : t('none')}
        </p>
        <p className="fga-caption text-admin-text-tertiary">
          {logo ? t('details', { width: logo.width, height: logo.height }) : null}
          {logo ? ' · ' : null}
          {t('hint')}
        </p>
      </div>
      <div className="flex items-center gap-8">
        <input
          ref={input}
          type="file"
          accept={TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <Button
          icon={<Upload strokeWidth={1.75} />}
          loading={upload.isPending}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {logo ? t('replace') : t('upload')}
        </Button>
        {logo ? (
          <Button
            variant="ghost"
            loading={remove.isPending}
            disabled={busy}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => notify.success(t('removed')),
                onError: (error) => notify.error(t('removeFailed', { reason: errorMessage(error) })),
              })
            }
          >
            {t('remove')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
