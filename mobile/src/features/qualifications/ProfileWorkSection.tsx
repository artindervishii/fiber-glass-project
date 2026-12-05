import { useRouter } from 'expo-router';
import { Award, ClipboardList, ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { ListGroup, SettingsRow } from '@/components';
import { useMyBriefings } from '@/features/briefings/api';
import { pendingBriefings } from '@/features/briefings/presentation';
import { useCanWriteSiteReports } from '@/features/site-reports/access';
import { isLanguage } from '@/i18n';

import { useMyQualifications } from './api';
import { issuesCaption } from './presentation';

/**
 * Profile › Work and safety: qualifications (with what has expired or expires soon), safety briefings (with
 * how many wait for confirmation) and, for supervisors, the daily site reports.
 */
export function ProfileWorkSection() {
  const router = useRouter();
  const { t, i18n } = useTranslation(['qualifications', 'briefings', 'siteReports']);
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const qualifications = useMyQualifications().data;
  const briefings = useMyBriefings().data;
  const pending = briefings ? pendingBriefings(briefings).length : 0;
  const canWriteReports = useCanWriteSiteReports();
  return (
    <ListGroup title={t('qualifications:profileSection')} testID="profile-work">
      <SettingsRow
        icon={Award}
        label={t('qualifications:title')}
        caption={(qualifications && issuesCaption(qualifications, language)) ?? undefined}
        onPress={() => router.push('/profile/qualifications')}
        testID="profile-qualifications"
      />
      <SettingsRow
        icon={ShieldCheck}
        label={t('briefings:title')}
        caption={pending > 0 ? t('briefings:summary.pending', { count: pending }) : undefined}
        onPress={() => router.push('/briefings')}
        testID="profile-briefings"
      />
      {canWriteReports ? (
        <SettingsRow
          icon={ClipboardList}
          label={t('siteReports:title')}
          onPress={() => router.push('/site-reports')}
          testID="profile-site-reports"
        />
      ) : null}
    </ListGroup>
  );
}
