import { ChevronRight, MapPin } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Card } from './Card';
import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
import { IconTile } from './IconTile';
import { useInListGroup } from './ListGroup';
import { StatusChip, type StatusChipProps } from './StatusChip';
import { Text } from './Text';

// ---------------------------------------------------------------- JobSiteRow

export interface JobSiteRowProps {
  name: string;
  address?: string;
  /** Shows a chevron and makes the card tappable. */
  canChange?: boolean;
  onChange?: () => void;
  testID?: string;
}

/** Job site card (handoff 2 "Card / Job site"). */
export function JobSiteRow({ name, address, canChange = false, onChange, testID }: JobSiteRowProps) {
  const theme = useTheme();
  const tappable = canChange && Boolean(onChange);
  return (
    <Card
      testID={testID}
      onPress={tappable ? onChange : undefined}
      accessibilityLabel={[name, address].filter(Boolean).join(', ')}
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <IconTile icon={MapPin} background="accentSubtle" color="textAccent" />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {address ? (
            <Text variant="labelCaption" color="textTertiary" numberOfLines={1}>
              {address}
            </Text>
          ) : null}
        </View>
        {tappable ? <Icon icon={ChevronRight} size={20} color={theme.colors.textTertiary} /> : null}
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------- TimesheetRow

export interface TimesheetRowProps {
  /** Short weekday ("Tue"). */
  weekday: string;
  /** Day of month ("24"). */
  day: string;
  /** "06:58 – 16:35". */
  range: string;
  /** "Break 0:45". */
  breakLabel?: string;
  /** Day total ("8:52"). */
  total: string;
  /** Unit under the total ("hours"). */
  unit: string;
  /** Day status chip (missing clock-out, correction pending, leave…). */
  status?: Pick<StatusChipProps, 'label' | 'tone' | 'icon'>;
  /** Muted row (weekend, future). */
  muted?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

/** Timesheet day row (handoff 2 "List / Timesheet day"). */
export function TimesheetRow({
  weekday,
  day,
  range,
  breakLabel,
  total,
  unit,
  status,
  muted = false,
  onPress,
  accessibilityLabel,
  testID,
}: TimesheetRowProps) {
  const theme = useTheme();
  const text: ColorName = muted ? 'textTertiary' : 'textPrimary';
  return (
    <Card
      testID={testID}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? `${weekday} ${day}, ${range}, ${total} ${unit}`}
    >
      <View style={[styles.row, { gap: theme.space[12] }]}>
        <View style={styles.dayColumn}>
          <Text variant="labelCaption" color="textTertiary" align="center">
            {weekday}
          </Text>
          <Text variant="numeralDay" color={text} align="center">
            {day}
          </Text>
        </View>
        <View style={[styles.flex, { gap: theme.space[4] }]}>
          <View>
            <Text variant="bodyStrong" color={text} numberOfLines={1}>
              {range}
            </Text>
            {breakLabel ? (
              <Text variant="labelCaption" color="textTertiary" numberOfLines={1}>
                {breakLabel}
              </Text>
            ) : null}
          </View>
          {status ? <StatusChip {...status} /> : null}
        </View>
        <View style={styles.totalColumn}>
          <Text variant="numeralRow" color={text} align="right">
            {total}
          </Text>
          <Text variant="labelCaption" color="textTertiary" align="right">
            {unit}
          </Text>
        </View>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------- LeaveRequestRow

export interface LeaveRequestRowProps {
  /** Leave type ("Annual leave"). */
  type: string;
  /** "Fri, 4 Dec 2026 · 1 working day". */
  dates: string;
  status: Pick<StatusChipProps, 'label' | 'tone' | 'icon'>;
  onPress?: () => void;
  testID?: string;
}

/** Leave request row (handoff 2 "List / Leave request"). */
export function LeaveRequestRow({ type, dates, status, onPress, testID }: LeaveRequestRowProps) {
  const theme = useTheme();
  return (
    <Card testID={testID} onPress={onPress} accessibilityLabel={`${type}, ${dates}, ${status.label}`}>
      <View style={{ gap: theme.space[6] }}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
            {type}
          </Text>
          <StatusChip {...status} />
        </View>
        <Text variant="labelCaption" color="textTertiary">
          {dates}
        </Text>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------- NotificationRow

export interface NotificationRowProps {
  icon: LucideIcon;
  /** Icon colour token (Status/Success Text for approvals, Status/Danger Text for problems, Text/Accent for news). */
  iconColor?: ColorName;
  title: string;
  body?: string;
  /** "09:14". */
  time: string;
  unread: boolean;
  onPress?: () => void;
  /** Spoken unread state ("Unread"). */
  unreadLabel?: string;
  testID?: string;
}

const UNREAD_DOT = 12;

/** Notification row (handoff 2 "List / Notification"); plain row inside a ListGroup, card otherwise. */
export function NotificationRow({
  icon,
  iconColor = 'textAccent',
  title,
  body,
  time,
  unread,
  onPress,
  unreadLabel,
  testID,
}: NotificationRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();

  const content = (
    <View
      style={[styles.notification, { gap: theme.space[12], paddingVertical: grouped ? theme.space[12] : 0 }]}
    >
      <View>
        <IconTile icon={icon} background="surfaceDefault" color={iconColor} />
        {unread ? (
          <View
            style={[
              styles.unreadDot,
              { backgroundColor: theme.colors.accentDefault, borderColor: theme.colors.surfaceDefault },
            ]}
          />
        ) : null}
      </View>
      <View style={[styles.flex, { gap: theme.space[2] }]}>
        <View style={[styles.row, { gap: theme.space[12] }]}>
          <Text variant={unread ? 'titleRow' : 'bodyStrong'} style={styles.flex} numberOfLines={2}>
            {title}
          </Text>
          <Text variant="labelCaption" color="textTertiary">
            {time}
          </Text>
        </View>
        {body ? (
          <Text variant="labelCaption" color="textSecondary" numberOfLines={3}>
            {body}
          </Text>
        ) : null}
      </View>
    </View>
  );

  const label = [unread ? unreadLabel : null, title, body, time].filter(Boolean).join(', ');

  if (!grouped) {
    return (
      <Card testID={testID} onPress={onPress} accessibilityLabel={label} padding={theme.space[16]}>
        {content}
      </Card>
    );
  }
  if (!onPress)
    return (
      <View testID={testID} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  dayColumn: { width: 44 },
  totalColumn: { alignItems: 'flex-end' },
  notification: { flexDirection: 'row', alignItems: 'flex-start' },
  unreadDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: UNREAD_DOT,
    height: UNREAD_DOT,
    borderRadius: UNREAD_DOT / 2,
    borderWidth: 2,
  },
});
