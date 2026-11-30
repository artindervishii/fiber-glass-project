import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Skeleton, Text } from '@/components';
import { useTheme } from '@/theme';

const AVATAR = 64;
const AVATAR_RING = 3;

/** "Arben Krasniqi" -> "AK". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toLocaleUpperCase();
}

interface ProfileCardProps {
  name: string;
  jobTitle?: string;
  employeeNumber?: string;
  loading?: boolean;
}

/** Identity card at the top of Profile (design/screens/profile/profile). */
export function ProfileCard({ name, jobTitle, employeeNumber, loading = false }: ProfileCardProps) {
  const theme = useTheme();
  const { t } = useTranslation('profile');
  return (
    <Card>
      <View style={[styles.row, { gap: theme.space[12] + theme.space[2] }]}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: theme.colors.surfaceBrand, borderColor: theme.colors.brandFiberCyan },
          ]}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="headingH2" color="textOnBrand" maxFontSizeMultiplier={1}>
            {initials(name)}
          </Text>
        </View>
        <View style={[styles.texts, { gap: theme.space[2] }]}>
          <Text variant="headingH2" numberOfLines={2} accessibilityRole="header">
            {name}
          </Text>
          {jobTitle ? (
            <Text variant="bodyDefault" color="textSecondary">
              {jobTitle}
            </Text>
          ) : loading ? (
            <Skeleton width="60%" height={18} />
          ) : null}
          {employeeNumber ? (
            <View
              style={[
                styles.chip,
                {
                  marginTop: theme.space[6],
                  borderRadius: theme.radius.chip,
                  backgroundColor: theme.colors.surfaceSunken,
                  minHeight: theme.size.statusChip,
                  paddingLeft: theme.space[8],
                  paddingRight: theme.space[8] + theme.space[2],
                },
              ]}
            >
              <Text variant="labelSection" color="textSecondary">
                {t('employeeId', { number: employeeNumber })}
              </Text>
            </View>
          ) : loading ? (
            <Skeleton width={140} height={theme.size.statusChip} style={{ marginTop: theme.space[6] }} />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: AVATAR_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
  chip: { alignSelf: 'flex-start', justifyContent: 'center' },
});
