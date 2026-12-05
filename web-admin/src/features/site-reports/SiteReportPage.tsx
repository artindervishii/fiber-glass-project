'use client';

import { Download, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/button/Button';
import { Card } from '@/components/data/Card';
import { Banner } from '@/components/feedback/Banner';
import { RecordChangedDialog } from '@/components/feedback/RecordChangedDialog';
import { ErrorState } from '@/components/feedback/States';
import { StatusMark } from '@/components/feedback/StatusBadge';
import { notify } from '@/components/feedback/Toaster';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { ConfirmDialog } from '@/components/overlay/Dialog';
import { PersonCell } from '@/components/table/cells';
import { useFormat } from '@/features/reports/format';
import { downloadThroughBff } from '@/features/reports/lookups';
import { RecordNotFound, RecordSkeleton } from '@/features/reports/parts';
import { PermissionDenied } from '@/features/shell';
import { ApiError } from '@/lib/api/errors';
import { useErrorMessage } from '@/lib/api/messages';
import { useCan } from '@/lib/auth/AccessProvider';
import { cn } from '@/lib/cn';
import { recordRoutes } from '@/lib/routes/records';
import {
  type SiteReportCrewMember,
  type SiteReportResponse,
  siteReportFiles,
  siteReportRoutes,
  useReopenSiteReport,
  useSiteReport,
} from './api';
import { IssueCallout, ReportStatus, WeatherLabel } from './parts';
import { PhotoGrid } from './Photos';

/** One site report as the office reads it: what the supervisor wrote, the crew from attendance, the photos. */
export function SiteReportPage({ id }: { id: string }) {
  const t = useTranslations('siteReports');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('sitereports.read')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('siteReports')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <Detail id={id} />;
}

function Detail({ id }: { id: string }) {
  const t = useTranslations('siteReports.detail');
  const tPage = useTranslations('siteReports');
  const tNav = useTranslations('shell.nav');
  const query = useSiteReport(id);

  if (query.isPending) return <RecordSkeleton label={t('loading')} />;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.code === 'NOT_FOUND') {
      return (
        <RecordNotFound
          title={t('notFoundTitle')}
          body={t('notFoundBody')}
          backHref={siteReportRoutes.list()}
          backLabel={t('backToList')}
        />
      );
    }
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <PageBody>
          <PermissionDenied area={tNav('siteReports')}>{tPage('denied')}</PermissionDenied>
        </PageBody>
      );
    }
    return (
      <PageBody>
        <ErrorState
          error={query.error}
          title={t('errorTitle')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      </PageBody>
    );
  }
  return <Report report={query.data} onReload={() => query.refetch()} reloading={query.isRefetching} />;
}

function Report({
  report,
  onReload,
  reloading,
}: {
  report: SiteReportResponse;
  onReload: () => Promise<unknown>;
  reloading: boolean;
}) {
  const t = useTranslations('siteReports.detail');
  const tNav = useTranslations('shell.nav');
  const format = useFormat();
  const errorMessage = useErrorMessage();
  const can = useCan();
  const canReopen = can('sitereports.manage') && report.status === 'SUBMITTED';
  const [downloading, setDownloading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [stale, setStale] = useState(false);
  const reopen = useReopenSiteReport(report.id);

  async function downloadPdf() {
    setDownloading(true);
    try {
      await downloadThroughBff(
        siteReportFiles.pdf(report.id),
        t('pdfName', { site: report.jobSite.name, date: report.date }),
      );
    } catch (error) {
      notify.error(t('downloadFailed', { reason: errorMessage(error) }), {
        label: t('tryAgain'),
        onClick: () => void downloadPdf(),
      });
    } finally {
      setDownloading(false);
    }
  }

  function confirmReopen() {
    reopen.mutate(report.version, {
      onSuccess: () => {
        setConfirming(false);
        notify.success(t('reopened'));
      },
      onError: (error) => {
        setConfirming(false);
        if (error instanceof ApiError && error.isConflict) setStale(true);
        else notify.error(t('reopenFailed', { reason: errorMessage(error) }));
      },
    });
  }

  const issues = Boolean(report.obstructions || report.incidents);
  return (
    <PageBody width="readable">
      <PageHeader
        breadcrumbs={[
          { label: tNav('siteReports'), href: siteReportRoutes.list() },
          { label: t('crumb', { site: report.jobSite.name, day: format.day(report.date) }) },
        ]}
        title={report.jobSite.name}
        titleExtra={<ReportStatus status={report.status} />}
        description={
          <>
            <span className="block">
              {[
                report.project?.name,
                format.dayFull(report.date),
                t('writtenBy', { name: report.author.displayName }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {report.submittedBy && report.submittedAt ? (
              <span className="block">
                {t('submittedBy', {
                  name: report.submittedBy.displayName,
                  moment: format.momentFull(report.submittedAt),
                })}
              </span>
            ) : null}
            {report.reopenedBy && report.reopenedAt ? (
              <span className="block">
                {t('reopenedBy', {
                  name: report.reopenedBy.displayName,
                  moment: format.momentFull(report.reopenedAt),
                })}
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            <Button size="large" onClick={() => void downloadPdf()} loading={downloading}>
              <Download aria-hidden strokeWidth={1.75} />
              {t('downloadPdf')}
            </Button>
            {canReopen ? (
              <Button size="large" onClick={() => setConfirming(true)}>
                <RotateCcw aria-hidden strokeWidth={1.75} />
                {t('reopen')}
              </Button>
            ) : null}
          </>
        }
      />
      {report.status === 'DRAFT' ? (
        <Banner tone="info" title={report.reopenedAt ? t('reopenedDraftTitle') : t('draftTitle')}>
          {t('draftBody', { name: report.author.displayName })}
        </Banner>
      ) : null}

      <Card title={t('sections.weather')}>
        {report.weather ? (
          <WeatherLabel weather={report.weather} className="fga-body-default" />
        ) : (
          <EmptyLine>{t('empty.weather')}</EmptyLine>
        )}
      </Card>

      <Card title={t('sections.work')}>
        {report.workPerformed ? (
          <Text>{report.workPerformed}</Text>
        ) : (
          <EmptyLine>{t('empty.work')}</EmptyLine>
        )}
      </Card>

      <Card title={t('sections.quantities')} flush={report.quantities.length > 0}>
        {report.quantities.length > 0 ? (
          <Quantities quantities={report.quantities} />
        ) : (
          <EmptyLine>{t('empty.quantities')}</EmptyLine>
        )}
      </Card>

      {issues ? (
        <>
          {report.obstructions ? (
            <IssueCallout kind="obstructions" title={t('sections.obstructions')}>
              {report.obstructions}
            </IssueCallout>
          ) : null}
          {report.incidents ? (
            <IssueCallout kind="incidents" title={t('sections.incidents')}>
              {report.incidents}
            </IssueCallout>
          ) : null}
        </>
      ) : (
        <Card title={t('sections.issues')}>
          <EmptyLine>{t('empty.issues')}</EmptyLine>
        </Card>
      )}

      <Card title={t('sections.notes')}>
        {report.notes ? <Text>{report.notes}</Text> : <EmptyLine>{t('empty.notes')}</EmptyLine>}
      </Card>

      <Card title={t('sections.crew')} description={t('crewSource')} flush={report.crew.length > 0}>
        {report.crew.length > 0 ? (
          <Crew crew={report.crew} total={report.crewWorkedMinutes} />
        ) : (
          <EmptyLine>{t('empty.crew')}</EmptyLine>
        )}
      </Card>

      <Card
        title={t('sections.photos')}
        actions={
          report.photos.length > 0 ? (
            <span className="fga-caption text-admin-text-tertiary tabular-nums">
              {t('photoCount', { count: report.photos.length })}
            </span>
          ) : undefined
        }
      >
        {report.photos.length > 0 ? (
          <PhotoGrid reportId={report.id} photos={report.photos} />
        ) : (
          <EmptyLine>{t('empty.photos')}</EmptyLine>
        )}
      </Card>

      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!reopen.isPending) setConfirming(open);
        }}
        icon={<RotateCcw strokeWidth={1.75} />}
        title={t('reopenDialog.title')}
        subtitle={t('crumb', { site: report.jobSite.name, day: format.day(report.date) })}
        confirmLabel={t('reopenDialog.confirm')}
        onConfirm={confirmReopen}
        pending={reopen.isPending}
      >
        {t('reopenDialog.body', { name: report.author.displayName })}
      </ConfirmDialog>
      <RecordChangedDialog
        open={stale}
        onOpenChange={setStale}
        reloading={reloading}
        onReload={() => void onReload().then(() => setStale(false))}
      />
    </PageBody>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="fga-body-default text-admin-text-tertiary">{children}</p>;
}

/** Text as the supervisor typed it: line breaks kept, long words wrapped. */
function Text({ children }: { children: string }) {
  return <p className="fga-body-default break-words whitespace-pre-line text-text-primary">{children}</p>;
}

const th =
  'h-table-row-compact px-12 fga-label whitespace-nowrap text-admin-text-tertiary first:pl-16 last:pr-16';
const td = 'h-table-row px-12 fga-body-default text-text-primary first:pl-16 last:pr-16';

function Quantities({ quantities }: { quantities: SiteReportResponse['quantities'] }) {
  const t = useTranslations('siteReports.detail');
  const tUnit = useTranslations('siteReports.units');
  const format = useFormatter();
  return (
    <div className="relative overflow-x-auto">
      <table aria-label={t('sections.quantities')} className="w-full border-collapse">
        <thead className="bg-admin-surface-subtle">
          <tr className="border-b border-admin-border-default">
            <th scope="col" className={cn(th, 'text-left')}>
              {t('quantityColumns.activity')}
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              {t('quantityColumns.quantity')}
            </th>
            <th scope="col" className={cn(th, 'text-left')}>
              {t('quantityColumns.unit')}
            </th>
          </tr>
        </thead>
        <tbody>
          {quantities.map((quantity, index) => (
            <tr
              key={`${quantity.activity}-${index}`}
              className="border-b border-admin-border-default last:border-b-0"
            >
              <td className={cn(td, 'break-words')}>{quantity.activity}</td>
              <td className={cn(td, 'w-0 text-right whitespace-nowrap tabular-nums')}>
                {format.number(quantity.quantity, { maximumFractionDigits: 2 })}
              </td>
              <td className={cn(td, 'w-0 whitespace-nowrap text-admin-text-secondary')}>
                {tUnit(quantity.unit, { count: quantity.quantity })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Crew({ crew, total }: { crew: readonly SiteReportCrewMember[]; total: number }) {
  const t = useTranslations('siteReports.detail');
  const format = useFormat();
  const can = useCan();
  // Profiles open for accounts that read other employees; the profile page itself says when one is out of scope.
  const canOpenProfiles = can('employees.read', 'TEAM');
  return (
    <div className="relative overflow-x-auto">
      <table aria-label={t('sections.crew')} className="w-full border-collapse">
        <thead className="bg-admin-surface-subtle">
          <tr className="border-b border-admin-border-default">
            <th scope="col" className={cn(th, 'text-left')}>
              {t('crewColumns.employee')}
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              {t('crewColumns.firstStart')}
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              {t('crewColumns.lastEnd')}
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              {t('crewColumns.worked')}
            </th>
          </tr>
        </thead>
        <tbody>
          {crew.map((member) => (
            <tr key={member.employee.id} className="border-b border-admin-border-default last:border-b-0">
              <td className={td}>
                {canOpenProfiles ? (
                  <Link
                    href={recordRoutes.employee(member.employee.id)}
                    className="inline-flex max-w-full rounded-control outline-none hover:underline focus-visible:shadow-focus-ring"
                  >
                    <PersonCell
                      name={member.employee.displayName}
                      secondary={member.employee.employeeNumber}
                    />
                  </Link>
                ) : (
                  <PersonCell name={member.employee.displayName} secondary={member.employee.employeeNumber} />
                )}
              </td>
              <td className={cn(td, 'text-right whitespace-nowrap tabular-nums')}>
                <time dateTime={member.firstStartAt}>{format.time(member.firstStartAt)}</time>
              </td>
              <td className={cn(td, 'text-right whitespace-nowrap tabular-nums')}>
                {member.working || !member.lastEndAt ? (
                  <StatusMark tone="success">{t('stillWorking')}</StatusMark>
                ) : (
                  <time dateTime={member.lastEndAt}>{format.time(member.lastEndAt)}</time>
                )}
              </td>
              <td className={cn(td, 'text-right whitespace-nowrap tabular-nums')}>
                {format.duration(member.workedMinutes)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-admin-border-strong">
            <th scope="row" colSpan={3} className={cn(td, 'text-left fga-body-strong')}>
              {t('total')}
            </th>
            <td className={cn(td, 'text-right fga-body-strong whitespace-nowrap tabular-nums')}>
              {format.duration(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
