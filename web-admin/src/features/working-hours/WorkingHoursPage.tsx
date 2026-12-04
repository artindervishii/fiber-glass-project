'use client';

import { getISOWeek } from 'date-fns';
import { useTimeZone, useTranslations } from 'next-intl';
import { addDaysIso, addMonthsIso, isIsoDate, toDate, todayIn } from '@/components/date/dates';
import { SegmentedControl } from '@/components/form/SegmentedControl';
import { PageBody, PageHeader } from '@/components/navigation/PageHeader';
import { PermissionDenied } from '@/features/shell';
import { useCan } from '@/lib/auth/AccessProvider';
import { useQueryParams } from '../employees/useQueryParams';
import { weekStartOf } from './api';
import { MonthSummary } from './MonthSummary';
import { MonthStepper, WeekStepper } from './Steppers';
import { WeekReviews } from './WeekReviews';

type View = 'week' | 'month';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Working Hours (07): the week with its review, or the month's totals, for everyone the reviewer may see. */
export function WorkingHoursPage() {
  const t = useTranslations('hours.page');
  const tNav = useTranslations('shell.nav');
  const can = useCan();
  if (!can('timesheets.read', 'TEAM')) {
    return (
      <PageBody>
        <PermissionDenied area={tNav('workingHours')}>{t('denied')}</PermissionDenied>
      </PageBody>
    );
  }
  return <WorkingHours />;
}

function WorkingHours() {
  const t = useTranslations('hours.page');
  const params = useQueryParams();
  const zone = useTimeZone() ?? 'Europe/Berlin';
  const today = todayIn(zone);
  const currentWeek = weekStartOf(today);
  const currentMonth = today.slice(0, 7);
  const view: View = params.get('view') === 'month' ? 'month' : 'week';

  const weekParam = params.get('week');
  const weekStart =
    weekParam && isIsoDate(weekParam) && weekStartOf(weekParam) <= currentWeek
      ? weekStartOf(weekParam)
      : currentWeek;
  const monthParam = params.get('month');
  const month =
    monthParam && MONTH.test(monthParam) && monthParam <= currentMonth ? monthParam : currentMonth;
  const monthFrom = `${month}-01`;
  const monthTo = addDaysIso(addMonthsIso(monthFrom, 1), -1);
  const isoWeek = getISOWeek(toDate(weekStart));

  // Switching periods keeps the filters but starts the list again at its first page.
  const setWeek = (next: string) =>
    params.set({ week: next === currentWeek ? undefined : next, page: undefined });
  const setMonth = (next: string) =>
    params.set({ month: next === currentMonth ? undefined : next, page: undefined });

  return (
    <PageBody>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <div className="flex flex-wrap items-center gap-12">
            {view === 'week' ? (
              <WeekStepper
                weekStart={weekStart}
                isoWeek={isoWeek}
                current={currentWeek}
                onChange={setWeek}
                noLaterThanCurrent
              />
            ) : (
              <MonthStepper month={month} current={currentMonth} onChange={setMonth} noLaterThanCurrent />
            )}
            <SegmentedControl<View>
              aria-label={t('viewLabel')}
              value={view}
              onValueChange={(next) =>
                params.set({
                  view: next === 'week' ? undefined : next,
                  status: undefined,
                  page: undefined,
                })
              }
              options={[
                { value: 'week', label: t('views.week') },
                { value: 'month', label: t('views.month') },
              ]}
            />
          </div>
        }
      />
      {view === 'week' ? (
        <WeekReviews weekStart={weekStart} isoWeek={isoWeek} />
      ) : (
        <MonthSummary from={monthFrom} to={monthTo} />
      )}
    </PageBody>
  );
}
