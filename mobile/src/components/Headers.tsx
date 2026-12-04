import { ArrowLeft, Bell } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { Text } from './Text';

const HOME_HEADER_HEIGHT = 64;
const BADGE = 18;
const BADGE_RING = 2;
const MAX_BADGE = 9;

// ---------------------------------------------------------------- IconButton

export interface IconButtonProps {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  /** Bordered surface button (bell on Home) instead of a bare 48 × 48 target. */
  bordered?: boolean;
  testID?: string;
  children?: ReactNode;
}

/** 48 × 48 icon button: bare (ghost) or outlined on the card surface (`bordered`, the bell on Home). */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  bordered = false,
  testID,
  children,
}: IconButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.iconButton,
        {
          width: theme.size.touchMinimum,
          height: theme.size.touchMinimum,
          borderRadius: theme.radius.control,
          backgroundColor: pressed
            ? theme.colors.surfacePressed
            : bordered
              ? theme.colors.surfaceDefault
              : undefined,
          borderColor: theme.colors.borderDefault,
          borderWidth: bordered ? 1 : 0,
        },
      ]}
    >
      <Icon icon={icon} size={theme.size.icon} color={theme.colors.textPrimary} />
      {children}
    </Pressable>
  );
}

// ---------------------------------------------------------------- HomeHeader

export interface HomeHeaderProps {
  /** "Friday, 27 November". */
  date: string;
  /** "Good morning, Arben". */
  greeting: string;
  unreadCount: number;
  onBellPress: () => void;
}

/** Home header (handoff 2 "Navigation / Home header"): date, greeting and the bell with unread count. */
export function HomeHeader({ date, greeting, unreadCount, onBellPress }: HomeHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const label =
    unreadCount > 0
      ? `${t('a11y.notifications')}, ${t('a11y.unreadCount', { count: unreadCount })}`
      : t('a11y.notifications');
  return (
    <View
      style={[
        styles.homeHeader,
        {
          minHeight: HOME_HEADER_HEIGHT,
          paddingHorizontal: theme.size.screenMargin,
          paddingTop: theme.space[8],
          paddingBottom: theme.space[12],
          gap: theme.space[12],
        },
      ]}
    >
      <View style={styles.flex}>
        <Text variant="labelCaption" color="textSecondary" numberOfLines={1}>
          {date}
        </Text>
        <Text variant="headingH2" numberOfLines={2} accessibilityRole="header">
          {greeting}
        </Text>
      </View>
      <IconButton icon={Bell} accessibilityLabel={label} onPress={onBellPress} bordered testID="home-bell">
        {unreadCount > 0 ? (
          <View
            style={[
              styles.badge,
              {
                top: theme.space[4],
                left: theme.size.touchMinimum / 2,
                paddingHorizontal: theme.space[4],
                backgroundColor: theme.colors.statusDanger,
                borderColor: theme.colors.surfaceDefault,
              },
            ]}
            pointerEvents="none"
          >
            <Text variant="labelBadge" color="statusOnDanger" maxFontSizeMultiplier={1}>
              {unreadCount > MAX_BADGE ? `${MAX_BADGE}+` : String(unreadCount)}
            </Text>
          </View>
        ) : null}
      </IconButton>
    </View>
  );
}

// ---------------------------------------------------------------- ScreenHeader

export interface ScreenHeaderProps {
  title: string;
  /** Shows the back button (title bar style). Without it the large tab-screen title is used. */
  onBack?: () => void;
  /** Element at the right edge (e.g. "Mark all read"). */
  action?: ReactNode;
  /** Bottom border once content scrolls under the header. */
  showDivider?: boolean;
}

/**
 * Title bar (56, back button 48 × 48, Heading/Screen 18) or the tab-screen title (Title/Large 24). Long titles
 * wrap to a second line. With an action, a title that does not fit beside it on one line (a long German word at
 * a large font scale) moves to its own line below the back button and the action, so neither is cut off.
 */
export function ScreenHeader({ title, onBack, action, showDivider = false }: ScreenHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const variant = onBack ? 'headingScreen' : 'titleLarge';
  // The slot's width is the same in both layouts, and the measured title is capped at the header's width, which
  // is always wider than the slot: so "wider than the slot" is exact and the layout cannot flip back and forth.
  const [slotWidth, setSlotWidth] = useState(0);
  const [titleWidth, setTitleWidth] = useState(0);
  const stacked = action != null && slotWidth > 0 && titleWidth > slotWidth;
  const titleText = (
    <Text variant={variant} numberOfLines={2} accessibilityRole="header" testID="screen-header-title">
      {title}
    </Text>
  );
  return (
    <View
      style={{
        borderBottomColor: theme.colors.borderDefault,
        borderBottomWidth: showDivider ? 1 : 0,
        backgroundColor: theme.colors.backgroundApp,
      }}
    >
      <View
        style={[
          styles.screenHeader,
          {
            minHeight: theme.size.header,
            paddingLeft: onBack ? theme.space[8] : theme.size.screenMargin,
            paddingRight: action ? theme.space[8] : theme.size.screenMargin,
            gap: theme.space[4],
          },
        ]}
      >
        {onBack ? (
          <IconButton
            icon={ArrowLeft}
            accessibilityLabel={t('actions.back')}
            onPress={onBack}
            testID="header-back"
          />
        ) : null}
        <View
          style={styles.flex}
          onLayout={(event) => setSlotWidth(event.nativeEvent.layout.width)}
          testID="screen-header-slot"
        >
          {stacked ? null : titleText}
        </View>
        {action}
      </View>
      {stacked ? (
        <View
          style={{ paddingHorizontal: theme.size.screenMargin, paddingBottom: theme.space[8] }}
          testID="screen-header-stacked"
        >
          {titleText}
        </View>
      ) : null}
      {action != null ? (
        <View
          style={styles.measure}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text
            variant={variant}
            numberOfLines={1}
            onLayout={(event) => setTitleWidth(event.nativeEvent.layout.width)}
            testID="screen-header-measure"
          >
            {title}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  homeHeader: { flexDirection: 'row', alignItems: 'center' },
  screenHeader: { flexDirection: 'row', alignItems: 'center' },
  // Off-screen copy of the title on one line, sized to its text (at most the header's width), for measuring.
  measure: { position: 'absolute', left: 0, top: 0, flexDirection: 'row', opacity: 0 },
  badge: {
    position: 'absolute',
    minWidth: BADGE + BADGE_RING * 2,
    height: BADGE + BADGE_RING * 2,
    borderRadius: (BADGE + BADGE_RING * 2) / 2,
    borderWidth: BADGE_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
