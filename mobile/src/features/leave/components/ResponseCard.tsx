import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Text } from '@/components';
import { initials } from '@/features/profile/components/ProfileCard';
import { useTheme } from '@/theme';

const AVATAR = 36;

/** Labelled text card ("Your note"). */
export function NoteCard({ title, body, testID }: { title: string; body: string; testID?: string }) {
  const theme = useTheme();
  return (
    <Card testID={testID}>
      <View style={{ gap: theme.space[4] }}>
        <Text variant="labelGroup" color="textTertiary">
          {title}
        </Text>
        <Text variant="bodyDefault" color="textSecondary">
          {body}
        </Text>
      </View>
    </Card>
  );
}

/**
 * The supervisor's answer: a plain "No response yet." while pending, then the reviewer with their
 * message. The decision itself is the status chip at the top of the screen, so the card stays neutral.
 */
export function ResponseCard({
  status,
  reviewerName,
  reviewerJobTitle,
  response,
  decidedLabel,
}: {
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewerName?: string;
  reviewerJobTitle?: string;
  response?: string;
  /** "9 Mar, 08:40". */
  decidedLabel?: string;
}) {
  const theme = useTheme();
  const { t } = useTranslation('leave');
  const decided = status === 'APPROVED' || status === 'REJECTED';
  if (!decided || !reviewerName) {
    if (status !== 'PENDING') return null;
    return <NoteCard title={t('details.response')} body={t('details.noResponse')} testID="leave-response" />;
  }
  const subtitle = [reviewerJobTitle, t('details.response'), decidedLabel].filter(Boolean).join(' · ');
  return (
    <Card testID="leave-response">
      <View style={{ gap: theme.space[8] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceBrand }]}>
            <Text variant="labelSection" color="textOnBrand">
              {initials(reviewerName)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="titleRow">{reviewerName}</Text>
            <Text variant="labelCaption" color="textSecondary">
              {subtitle}
            </Text>
          </View>
        </View>
        {response ? <Text variant="bodyDefault">{response}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
