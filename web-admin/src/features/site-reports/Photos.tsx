'use client';

import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { type KeyboardEvent, useRef, useState } from 'react';
import { IconButton } from '@/components/button/IconButton';
import { Spinner } from '@/components/button/Spinner';
import { useFormat } from '@/features/reports/format';
import { bffUrl } from '@/features/reports/lookups';
import { cn } from '@/lib/cn';
import { siteReportFiles, type SiteReportPhotoResponse } from './api';

/*
 * A report's photos: a thumbnail grid and a lightbox. The images load from the dashboard server, which adds the
 * session's token; the page never sees a backend address or a token.
 */

/** The thumbnail grid; a thumbnail opens the lightbox on that photo. */
export function PhotoGrid({
  reportId,
  photos,
}: {
  reportId: string;
  photos: readonly SiteReportPhotoResponse[];
}) {
  const t = useTranslations('siteReports.photos');
  const thumbnails = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState<number>();
  /** The photo shown last; closing returns focus to its thumbnail, not to the one that opened the lightbox. */
  const lastShown = useRef(0);
  const show = (index: number | undefined) => {
    if (index !== undefined) lastShown.current = index;
    setOpen(index);
  };
  return (
    <>
      <ul className="grid grid-cols-2 gap-8 tablet:grid-cols-3 laptop:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.id} className="min-w-0">
            <button
              ref={(element) => {
                thumbnails.current[index] = element;
              }}
              type="button"
              onClick={() => show(index)}
              aria-label={
                photo.caption
                  ? t('open', { position: index + 1, caption: photo.caption })
                  : t('openNoCaption', { position: index + 1 })
              }
              className="group flex w-full flex-col gap-4 rounded-control text-left outline-none focus-visible:shadow-focus-ring"
            >
              <Thumbnail src={bffUrl(siteReportFiles.photo(reportId, photo.id))} />
              {photo.caption ? (
                <span className="truncate fga-caption text-admin-text-secondary">{photo.caption}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      {open !== undefined ? (
        <Lightbox
          reportId={reportId}
          photos={photos}
          index={open}
          onIndexChange={show}
          onClose={() => show(undefined)}
          onRestoreFocus={() => thumbnails.current[lastShown.current]?.focus()}
        />
      ) : null}
    </>
  );
}

function Thumbnail({ src }: { src: string }) {
  const t = useTranslations('siteReports.photos');
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-control border border-admin-border-default bg-surface-sunken group-hover:border-admin-border-strong">
      {failed ? (
        <span className="flex flex-col items-center gap-4 px-8 text-center fga-caption text-admin-text-tertiary">
          <ImageOff aria-hidden className="size-16" strokeWidth={1.75} />
          {t('thumbnailFailed')}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- served by the dashboard server with the session; next/image would cache it
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      )}
    </span>
  );
}

function Lightbox({
  reportId,
  photos,
  index,
  onIndexChange,
  onClose,
  onRestoreFocus,
}: {
  reportId: string;
  photos: readonly SiteReportPhotoResponse[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Moves focus back to the page once the lightbox has closed. */
  onRestoreFocus: () => void;
}) {
  const t = useTranslations('siteReports.photos');
  const tActions = useTranslations('common.actions');
  const format = useFormat();
  const content = useRef<HTMLDivElement>(null);
  const photo = photos[index]!;
  const total = photos.length;
  const hasPrevious = index > 0;
  const hasNext = index < total - 1;
  const alt = photo.caption
    ? t('alt', { position: index + 1, caption: photo.caption })
    : t('altNoCaption', { position: index + 1 });

  /**
   * Steps to another photo. At the first or last photo the button just pressed turns disabled and would drop focus
   * out of the dialog, so focus goes to the dialog itself, where the arrow keys keep working.
   */
  const show = (next: number) => {
    onIndexChange(next);
    if (next === 0 || next === total - 1) content.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft' && hasPrevious) {
      event.preventDefault();
      onIndexChange(index - 1);
    } else if (event.key === 'ArrowRight' && hasNext) {
      event.preventDefault();
      onIndexChange(index + 1);
    }
  };

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay-scrim motion-safe:animate-fade-in" />
        <DialogPrimitive.Content
          ref={content}
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          // Focus starts on the dialog, not on its first button: no tooltip pops up, and Esc closes at once.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onRestoreFocus();
          }}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex h-[calc(100dvh-var(--spacing-48))] w-[calc(100vw-var(--spacing-32))] max-w-readable -translate-x-1/2 -translate-y-1/2 flex-col',
            'overflow-hidden rounded-dialog border border-admin-border-default bg-surface-default shadow-overlay outline-none motion-safe:animate-scale-in',
          )}
        >
          <div className="flex items-center gap-8 border-b border-admin-border-default py-8 pr-8 pl-16">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate fga-heading-dialog text-text-primary tabular-nums">
              {t('position', { position: index + 1, total })}
            </DialogPrimitive.Title>
            <IconButton
              variant="outline"
              label={t('previous')}
              icon={<ChevronLeft strokeWidth={1.75} />}
              onClick={() => show(index - 1)}
              disabled={!hasPrevious}
              shortcut="←"
            />
            <IconButton
              variant="outline"
              label={t('next')}
              icon={<ChevronRight strokeWidth={1.75} />}
              onClick={() => show(index + 1)}
              disabled={!hasNext}
              shortcut="→"
            />
            <DialogPrimitive.Close asChild>
              <IconButton label={tActions('close')} icon={<X strokeWidth={1.75} />} noTooltip />
            </DialogPrimitive.Close>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center bg-surface-sunken p-8">
            <LargePhoto key={photo.id} src={bffUrl(siteReportFiles.photo(reportId, photo.id))} alt={alt} />
          </div>
          <div className="flex flex-col gap-2 border-t border-admin-border-default px-16 py-12">
            <p
              className={cn(
                'break-words',
                photo.caption
                  ? 'fga-body-strong text-text-primary'
                  : 'fga-body-default text-admin-text-tertiary',
              )}
            >
              {photo.caption ?? t('noCaption')}
            </p>
            <p className="fga-caption text-admin-text-tertiary">
              {t('uploaded', {
                name: photo.uploadedBy.displayName,
                moment: format.momentFull(photo.uploadedAt),
              })}
            </p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** One photo at full size; keyed by photo, so a new photo starts in the loading state. */
function LargePhoto({ src, alt }: { src: string; alt: string }) {
  const t = useTranslations('siteReports.photos');
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  return (
    <>
      {state === 'loading' ? (
        <span
          role="status"
          className="absolute inset-0 flex items-center justify-center gap-8 fga-body-default text-admin-text-tertiary"
        >
          <Spinner />
          {t('loading')}
        </span>
      ) : null}
      {state === 'failed' ? (
        <span
          role="alert"
          className="flex flex-col items-center gap-8 fga-body-default text-admin-text-tertiary"
        >
          <ImageOff aria-hidden className="size-20" strokeWidth={1.75} />
          {t('failed')}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- served by the dashboard server with the session; next/image would cache it
        <img
          src={src}
          alt={alt}
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
          className={cn('max-h-full max-w-full object-contain', state === 'loading' && 'invisible')}
        />
      )}
    </>
  );
}
