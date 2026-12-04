'use client';

import { Download, Eye, EyeOff, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { Skeleton } from '@/components/feedback/Skeleton';
import { Badge } from '@/components/feedback/StatusBadge';
import { useFormat } from '@/features/reports/format';
import { downloadThroughBff, fetchThroughBff } from '@/features/reports/lookups';
import { DetailList, DetailRow } from '@/features/reports/parts';
import { useErrorMessage } from '@/lib/api/messages';
import type { LeaveDocument, LeaveRequest } from './api';

/*
 * The doctor's certificate of a sick leave. Only accounts the backend lets open the employee's medical documents
 * (documents.medical.read in scope) see the file; everyone else sees a restricted tile. The file is fetched
 * through the dashboard server, never cached, and each opening is audited by the backend.
 */

const PREVIEWABLE = new Set(['image/jpeg', 'image/png', 'application/pdf']);

function contentPath(document: LeaveDocument) {
  return `/api/v1/documents/${encodeURIComponent(document.id)}/content`;
}

export function CertificateCard({ request, canOpen }: { request: LeaveRequest; canOpen: boolean }) {
  const t = useTranslations('leave.certificate');
  const format = useFormat();
  const requirement = (
    <>
      <DetailRow label={t('expected')}>{request.certificateRequired ? t('yes') : t('notRequired')}</DetailRow>
      {request.certificateDueOn ? (
        <DetailRow label={t('dueOnLabel')}>
          <span className="flex flex-col gap-2">
            <span>{format.dayFull(request.certificateDueOn)}</span>
            <span className="fga-caption text-admin-text-tertiary">{t('dueNote')}</span>
          </span>
        </DetailRow>
      ) : null}
    </>
  );

  if (!canOpen) {
    return (
      <Card
        title={t('title')}
        actions={
          <Badge tone="danger" icon={Lock}>
            {t('restrictedBadge')}
          </Badge>
        }
      >
        <div className="flex flex-col gap-16">
          <div className="flex flex-col items-center gap-8 rounded-card bg-surface-sunken px-16 py-32 text-center">
            <Lock aria-hidden className="size-20 text-admin-text-tertiary" strokeWidth={1.75} />
            <p className="fga-body-strong text-text-primary">{t('restrictedTitle')}</p>
            <p className="max-w-readable fga-body-default text-admin-text-secondary">{t('restrictedBody')}</p>
          </div>
          <DetailList>{requirement}</DetailList>
        </div>
      </Card>
    );
  }

  return (
    <Card
      title={t('title')}
      actions={
        <Badge tone="danger" icon={Lock}>
          {t('medicalBadge')}
        </Badge>
      }
    >
      <div className="flex flex-col gap-16">
        {request.documents.length === 0 ? (
          <p className="fga-body-default text-admin-text-secondary">
            {request.certificateRequired ? t('notUploadedYet') : t('noneUploaded')}
          </p>
        ) : (
          request.documents.map((document) => <DocumentItem key={document.id} document={document} />)
        )}
        <DetailList>{requirement}</DetailList>
      </div>
    </Card>
  );
}

function DocumentItem({ document }: { document: LeaveDocument }) {
  const t = useTranslations('leave.certificate');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const [previewing, setPreviewing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<unknown>();
  const canPreview = PREVIEWABLE.has(document.contentType);

  async function download() {
    setError(undefined);
    setDownloading(true);
    try {
      await downloadThroughBff(contentPath(document), document.fileName);
    } catch (failure) {
      setError(failure);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-12">
      {error ? (
        <Banner tone="danger" title={t('openFailed')}>
          {errorMessage(error)}
        </Banner>
      ) : null}
      {previewing ? <Preview document={document} onError={setError} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="truncate fga-body-strong text-text-primary">{document.fileName}</p>
          <p className="fga-caption text-admin-text-tertiary">
            {t('fileMeta', {
              size: format.bytes(document.sizeBytes),
              uploaded: format.moment(document.uploadedAt),
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-8">
          {canPreview ? (
            <Button onClick={() => setPreviewing((open) => !open)} aria-expanded={previewing}>
              {previewing ? (
                <EyeOff aria-hidden strokeWidth={1.75} />
              ) : (
                <Eye aria-hidden strokeWidth={1.75} />
              )}
              {previewing ? t('hidePreview') : t('preview')}
            </Button>
          ) : null}
          <Button onClick={() => void download()} loading={downloading}>
            <Download aria-hidden strokeWidth={1.75} />
            {t('download')}
          </Button>
        </div>
      </div>
      <p className="fga-caption text-admin-text-tertiary">{t('auditNote')}</p>
    </div>
  );
}

/** The file shown in the page from an object URL that lives only while the preview is open. */
function Preview({ document, onError }: { document: LeaveDocument; onError: (error: unknown) => void }) {
  const t = useTranslations('leave.certificate');
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    let objectUrl: string | undefined;
    let cancelled = false;
    fetchThroughBff(contentPath(document), document.fileName).then(
      ({ blob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      },
      (failure: unknown) => {
        if (!cancelled) onError(failure);
      },
    );
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [document, onError]);

  if (!url) {
    return (
      <div role="status" aria-label={t('loadingPreview')}>
        <Skeleton className="h-[20rem] w-full" />
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-card border border-admin-border-default bg-surface-sunken">
      {document.contentType === 'application/pdf' ? (
        <iframe src={url} title={t('previewOf', { name: document.fileName })} className="h-[32rem] w-full" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a private object URL; next/image would proxy it
        <img
          src={url}
          alt={t('previewOf', { name: document.fileName })}
          className="mx-auto max-h-[32rem] w-auto object-contain"
        />
      )}
    </div>
  );
}
