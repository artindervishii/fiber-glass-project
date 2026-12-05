import { router } from 'expo-router';
import { ShieldAlert } from 'lucide-react-native';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { InlineBanner } from '@/components';
import { isLanguage } from '@/i18n';

import { useMyBriefings } from './api';
import { briefingDateLine, pendingBriefings } from './presentation';

/**
 * Home: while a safety briefing waits for confirmation, one attention card with the most urgent one ("Due 12 Dec"
 * in amber, "Overdue" in red) and "+N more". Tapping opens that briefing.
 */
export function BriefingHomeCard() {
  const { t, i18n } = useTranslation('briefings');
  const language = isLanguage(i18n.language) ? i18n.language : undefined;
  const { data } = useMyBriefings();
  const pending = useMemo(() => pendingBriefings(data ?? []), [data]);
  const first = pending[0];
  if (!first) return null;
  const more = pending.length - 1;
  const when = first.overdue ? t('status.OVERDUE') : briefingDateLine(first, { language });
  const body = [first.title, when, more > 0 ? t('home.more', { count: more }) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/briefings/[id]', params: { id: first.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${t('home.title')}, ${body}`}
      testID="home-briefing"
    >
      {({ pressed }) => (
        <InlineBanner
          tone={first.overdue ? 'danger' : 'warning'}
          icon={ShieldAlert}
          title={t('home.title')}
          body={body}
          style={pressed ? styles.pressed : undefined}
        />
      )}
    </Pressable>
  );
}

const PRESSED_OPACITY = 0.85;

const styles = StyleSheet.create({
  pressed: { opacity: PRESSED_OPACITY },
});
