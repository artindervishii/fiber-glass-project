import { ChevronRight, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme, type ColorName } from '@/theme';

import { Card } from './Card';
import { haptics } from './haptics';
import { Icon, type LucideIcon } from './icons';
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

/** Job site card: a text-size pin, the site name and its address, and a chevron when it can be changed. */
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
        <Icon icon={MapPin} size={theme.size.iconMd} color={theme.colors.textSecondary} />
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {address ? (
            <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>
              {address}
            </Text>
          ) : null}
        </View>
        {tappable ? (
          <Icon icon={ChevronRight} size={theme.size.iconMd} color={theme.colors.textTertiary} />
        ) : null}
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------- Row shell

interface ListRowProps {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel: string;
  testID?: string;
}

/**
 * Chrome for list rows: a plain row inside a ListGroup (pressed state bleeds to the group's edges), a card
 * everywhere else.
 */
function ListRow({ children, onPress, accessibilityLabel, testID }: ListRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();

  if (!grouped) {
    return (
      <Card testID={testID} onPress={onPress} accessibilityLabel={accessibilityLabel}>
        {children}
      </Card>
    );
  }
  if (!onPress) {
    return (
      <View testID={testID} accessible accessibilityLabel={accessibilityLabel}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        marginHorizontal: -theme.space[16],
        paddingHorizontal: theme.space[16],
        backgroundColor: pressed ? theme.colors.surfacePressed : undefined,
      })}
    >
      {children}
    </Pressable>
  );
}

// ---------------------------------------------------------------- TimesheetRow

interface TimesheetRowBase {
  /** Short weekday ("Tue"). */
  weekday: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

export interface TimesheetDayRowProps extends TimesheetRowBase {
  /** Day of month ("24"). */
  day: string;
  /** "06:58 – 16:35"; omit on a leave day that only shows its chip. */
  range?: string;
  /** Second line under the range ("Break 0:45", "Today · working"). */
  breakLabel?: string;
  /** Day total ("8:52", "–:––"). */
  total: string;
  /** Unit under the total ("hours"); the grouped week list draws none. */
  unit?: string;
  /** `danger` for the missing clock-out total "–:––". */
  totalTone?: 'danger';
  /** Day status chip (missing clock-out, correction pending, leave…). */
  status?: Pick<StatusChipProps, 'label' | 'tone' | 'icon'>;
  /** Today: the day column is the selected state, on Action/Primary (navy; off-white in dark). */
  today?: boolean;
  /** Muted row (future days). */
  muted?: boolean;
  offDayCaption?: undefined;
}

export interface TimesheetOffDayRowProps extends TimesheetRowBase {
  /** Compact off-day row: the weekday plus this caption only ("28 Nov · Weekend"). */
  offDayCaption: string;
}

export type TimesheetRowProps = TimesheetDayRowProps | TimesheetOffDayRowProps;

/** Day column widths and radius as drawn (week list 40, component master 44). */
const DAY_COLUMN_GROUPED = 40;
const DAY_COLUMN_CARD = 44;

/**
 * Timesheet day row (handoff 2 "List / Timesheet day"). Inside a ListGroup it is the plain row of
 * design/screens/hours/week; on its own, the card from the component master.
 */
export function TimesheetRow(props: TimesheetRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();
  const dayColumnWidth = grouped ? DAY_COLUMN_GROUPED : DAY_COLUMN_CARD;
  const { weekday, onPress, testID } = props;

  if (props.offDayCaption !== undefined) {
    return (
      <ListRow
        onPress={onPress}
        accessibilityLabel={props.accessibilityLabel ?? `${weekday}, ${props.offDayCaption}`}
        testID={testID}
      >
        <View style={[styles.row, { gap: theme.space[12], paddingVertical: grouped ? theme.space[12] : 0 }]}>
          <View style={{ width: dayColumnWidth, paddingVertical: theme.space[2] }}>
            <Text variant="labelTab" color="textTertiary" align="center">
              {weekday}
            </Text>
          </View>
          <Text variant="labelCaption" color="textTertiary" style={styles.flex} numberOfLines={1}>
            {props.offDayCaption}
          </Text>
        </View>
      </ListRow>
    );
  }

  const { day, range, breakLabel, total, unit, totalTone, status, today = false, muted = false } = props;
  const text: ColorName = muted ? 'textTertiary' : 'textPrimary';
  // Today sits on Action/Primary (navy; off-white in dark); light dims the weekday as drawn.
  const todayWeekday: ColorName = theme.scheme === 'dark' ? 'actionOnPrimary' : 'textOnBrandSecondary';
  const label =
    props.accessibilityLabel ??
    [`${weekday} ${day}`, range, breakLabel, status?.label, [total, unit].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');

  return (
    <ListRow onPress={onPress} accessibilityLabel={label} testID={testID}>
      <View style={[styles.row, { gap: theme.space[12], paddingVertical: grouped ? theme.space[6] : 0 }]}>
        <View
          testID={testID ? `${testID}-day` : undefined}
          style={{
            width: dayColumnWidth,
            paddingVertical: theme.space[2],
            borderRadius: theme.radius.control,
            backgroundColor: today ? theme.colors.actionPrimary : undefined,
          }}
        >
          <Text
            variant={grouped ? 'labelTab' : 'labelCaption'}
            color={today ? todayWeekday : 'textTertiary'}
            align="center"
          >
            {weekday}
          </Text>
          <Text
            variant={grouped ? 'numeralRow' : 'numeralDay'}
            color={today ? 'actionOnPrimary' : text}
            align="center"
          >
            {day}
          </Text>
        </View>
        <View style={[styles.flex, { gap: theme.space[2] }]}>
          {range ? (
            <View>
              <Text variant="numeralBody" color={text} numberOfLines={1}>
                {range}
              </Text>
              {breakLabel ? (
                <Text variant="labelCaption" color="textSecondary" numberOfLines={1}>
                  {breakLabel}
                </Text>
              ) : null}
            </View>
          ) : null}
          {status ? <StatusChip {...status} /> : null}
        </View>
        <View style={styles.totalColumn}>
          <Text
            variant="numeralRow"
            color={totalTone === 'danger' ? 'statusDangerText' : text}
            align="right"
            testID={testID ? `${testID}-total` : undefined}
          >
            {total}
          </Text>
          {unit ? (
            <Text variant="labelCaption" color="textTertiary" align="right">
              {unit}
            </Text>
          ) : null}
        </View>
      </View>
    </ListRow>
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

/**
 * Leave request row (handoff 2 "List / Leave request"). Inside a ListGroup: type and dates left, chip right
 * (design/screens/leave/overview); on its own: the card from the component master.
 */
export function LeaveRequestRow({ type, dates, status, onPress, testID }: LeaveRequestRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();
  const label = `${type}, ${dates}, ${status.label}`;

  return (
    <ListRow onPress={onPress} accessibilityLabel={label} testID={testID}>
      {grouped ? (
        <View style={[styles.row, { gap: theme.space[12], paddingVertical: theme.space[6] }]}>
          <View style={styles.flex}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {type}
            </Text>
            <Text variant="labelCaption" color="textSecondary">
              {dates}
            </Text>
          </View>
          <StatusChip {...status} />
        </View>
      ) : (
        <View style={{ gap: theme.space[6] }}>
          <View style={[styles.row, { gap: theme.space[12] }]}>
            <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
              {type}
            </Text>
            <StatusChip {...status} />
          </View>
          <Text variant="labelCaption" color="textSecondary">
            {dates}
          </Text>
        </View>
      )}
    </ListRow>
  );
}

// ---------------------------------------------------------------- NotificationRow

export interface NotificationRowProps {
  icon: LucideIcon;
  /** Icon colour token (Status/Success Text for approvals, Status/Danger Text for problems). Default Text/Secondary. */
  iconColor?: ColorName;
  title: string;
  body?: string;
  /** "09:14". */
  time: string;
  unread: boolean;
  onPress?: () => void;
  /** Spoken unread state ("Unread"). */
  unreadLabel?: string;
  /** Shown under the body, e.g. an announcement's priority StatusChip. */
  chip?: ReactNode;
  testID?: string;
}

const UNREAD_DOT = 8;

/**
 * Notification row: a text-size icon, the title (500 and a small accent dot while unread, 400 secondary once
 * read), the time and the body. Plain row inside a ListGroup, card otherwise.
 */
export function NotificationRow({
  icon,
  iconColor = 'textSecondary',
  title,
  body,
  time,
  unread,
  onPress,
  unreadLabel,
  chip,
  testID,
}: NotificationRowProps) {
  const theme = useTheme();
  const grouped = useInListGroup();
  const label = [unread ? unreadLabel : null, title, body, time].filter(Boolean).join(', ');

  return (
    <ListRow onPress={onPress} accessibilityLabel={label} testID={testID}>
      <View
        style={[
          styles.notification,
          { gap: theme.space[12], paddingVertical: grouped ? theme.space[12] : 0 },
        ]}
      >
        <View style={{ height: theme.text.titleRow.style.lineHeight, justifyContent: 'center' }}>
          <Icon icon={icon} size={theme.size.iconMd} color={theme.colors[iconColor]} />
        </View>
        <View style={[styles.flex, { gap: theme.space[2] }]}>
          <View style={[styles.titleLine, { gap: theme.space[12] }]}>
            <Text
              variant={unread ? 'titleRow' : 'bodyDefault'}
              color={unread ? 'textPrimary' : 'textSecondary'}
              style={styles.flex}
              numberOfLines={2}
              // A long compound beside the time ("Synchronisierungsproblem" at large text) breaks with a hyphen
              // instead of being cut mid-word.
              android_hyphenationFrequency="normal"
            >
              {title}
            </Text>
            <View
              style={[styles.row, { gap: theme.space[6], minHeight: theme.text.titleRow.style.lineHeight }]}
            >
              {unread ? (
                <View
                  testID={testID ? `${testID}-unread` : undefined}
                  style={[styles.unreadDot, { backgroundColor: theme.colors.accentDefault }]}
                />
              ) : null}
              <Text variant="numeralCaption" color="textTertiary">
                {time}
              </Text>
            </View>
          </View>
          {body ? (
            <Text variant="bodySmall" color="textSecondary" numberOfLines={3}>
              {body}
            </Text>
          ) : null}
          {chip}
        </View>
      </View>
    </ListRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  totalColumn: { alignItems: 'flex-end' },
  notification: { flexDirection: 'row', alignItems: 'flex-start' },
  titleLine: { flexDirection: 'row', alignItems: 'flex-start' },
  unreadDot: { width: UNREAD_DOT, height: UNREAD_DOT, borderRadius: UNREAD_DOT / 2 },
});
