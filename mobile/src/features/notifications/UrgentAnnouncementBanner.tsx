import { Siren } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { InlineBanner } from '@/components';

import { useUrgentBanner } from './useUrgentBanner';

/**
 * One compact banner under Home's header for unread Urgent announcements: the latest, with "+N more"
 * when there are several. Tapping opens it; once read it leaves the banner.
 */
export function UrgentAnnouncementBanner() {
  const { t } = useTranslation('notifications');
  const banner = useUrgentBanner();
  if (!banner) return null;
  const title = banner.latest.title ?? t('type.ANNOUNCEMENT.title');
  const body = banner.more > 0 ? t('urgent.more', { count: banner.more }) : t('urgent.one');
  return (
    <Pressable
      onPress={banner.open}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${body}`}
      testID="home-urgent"
    >
      <InlineBanner tone="danger" icon={Siren} title={title} body={body} />
    </Pressable>
  );
}
