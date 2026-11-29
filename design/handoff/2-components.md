# Developer handoff · 2 · Components and states

Source: Lindi node `1:18816`, document revision 167. State examples are also saved as outlines in `../components/`.

Every reusable component, its states and the tokens behind them. Build each one once and reuse it on every screen.

## Button · one component, seven variants, four states

| Variant | Fill · label | Default | Pressed | Disabled | Loading |
| --- | --- | --- | --- | --- | --- |
| Primary | Action/Primary · Action/On Primary | Submit Request | Submit Request | Submit Request | Sending… |
| Success | Status/Success · Status/On Success | Start Work | Start Work | Start Work | Starting… |
| Warning | Status/Warning · Brand/Navy | Start Break | Start Break | Start Break | Starting… |
| Danger | Status/Danger · white | Confirm Stop Work | Confirm Stop Work | Confirm Stop Work | Stopping… |
| Danger tonal | Status/Danger Subtle · Danger Text | Stop Work | Stop Work | Stop Work | Stopping… |
| Secondary | Surface/Default · 1.5 px Border/Strong | Keep working | Keep working | Keep working | Loading… |
| Text | No fill · Text/Accent | View today’s details | View today’s details | View today’s details | Loading… |

Pressed fills are the `… Pressed` tokens in board 1.

### Sizes

| Size | Spec | Example label |
| --- | --- | --- |
| Hero | Hero 72 · radius 16 · label 20 / 24 · icon gap 12 (width fills the content column) | Start Work |
| Default | Default 56 · label 17 / 24 | Back to Home |
| Compact | Compact 48 · label 15 / 22 | Upload file |

The board labels this group “Hero, default, compact · Width fills the content column”.

- Pressed changes the fill only. No scale, no shadow. Add a light haptic on press.
- Disabled is the same for every solid variant: Action/Disabled fill, Text/Disabled label.
- Loading keeps the fill, swaps the icon for a 24 px spinner and blocks a second tap.
- Labels stay on one line. If a translation does not fit, shorten the string. Never shrink the font.
- Keyboard and switch access: 2 px Border/Focus ring, 2 px outside the button.

## Text field · six states

| State | Value shown |
| --- | --- |
| Default | Employee ID (placeholder) |
| Focused · 2 px Border/Focus | FG-20 |
| Filled | FG-2041 |
| Error · 2 px Status/Danger | FG-20, with the error line “Enter your full employee ID, like FG-2041.” |
| Disabled | FG-2041 |
| Read-only | Crew 4 · Underground North |

- Height 56 · radius 12 · padding 14 · label FG/Label/Field, 6 px above · text FG/Body/Input.
- Error text is FG/Label/Caption in Status/Danger Text with a 16 px icon, 6 px below the field.
- Validate when the field loses focus and again on submit. Never while the worker is typing.

## Choice chip · leave type, correction reason

| State | Example |
| --- | --- |
| Default | Annual leave |
| Selected | Sick leave |
| Two lines, German | Unbezahlter Urlaub |
| Disabled | Other |

Minimum height 56, two per row with an 8 px gap. The label may wrap to two lines. One tap selects.

## Status chip · height 28, never colour alone

Examples: Working, Approved, Pending, Rejected, Cancelled, Annual leave, Saved on device.

Radius 8 · padding 8 left, 12 right · icon 16 · label FG/Label/Section · subtle fill with matching text token.

## Tab bar

Items: Home · Hours · Leave · Profile.

- 54 px of content plus the bottom safe-area inset. Each tab is a quarter of the width.
- Active: 60 × 32 pill, radius 10, Navigation/Active Pill with Navigation/Active Icon, label weight 700.

## Component map · Lindi component to code

| Lindi component | Code component | Props |
| --- | --- | --- |
| Button / all variants | AppButton | variant, size, label, icon, disabled, loading, onPress |
| Input / Default, Error, Password | TextField | label, value, error, secure, editable, leftIcon, onChangeText |
| Choice chip | ChoiceChip | label, selected, disabled, onPress |
| Chip / Work, Request, Sync, Day | StatusChip | tone: brand, success, warning, danger, neutral, accent · icon · label |
| Control / Segmented | SegmentedControl | options, value, onChange |
| Hero / Idle, Live, Break | HeroCard | state: idle, starting, working, break, completed · time · site |
| Strand / Week | WeekStrand | days[7]: recorded, today, leave, open, off, future · total · target |
| Strand / Progress | StrandProgress | value, target |
| Card / Job site | JobSiteRow | name, address, canChange, onChange |
| List / Timesheet day | TimesheetRow | date, start, end, breakTime, total, status, onPress |
| List / Leave request | LeaveRequestRow | type, dates, days, status, onPress |
| List / Notification | NotificationRow | icon, title, body, time, unread, onPress |
| List / Settings row | SettingsRow | icon, label, value, control: chevron, toggle, none |
| Navigation / Bottom bar | TabBar | active: home, hours, leave, profile |
| Navigation / Home header | HomeHeader | date, greeting, unreadCount, onBellPress |
| Navigation / Title bar | ScreenHeader | title, onBack, action |
| Bottom sheet layer | BottomSheet | title, children, dismissible, onClose |
| Dialog layer | ConfirmDialog | title, body, confirmLabel, cancelLabel, tone |
| Toast layer | Toast | tone, message, duration: 3000 ms |
| Banner in content | InlineBanner | tone: warning, danger, success, offline · title · body · action |
| Certificate upload | CertificateUpload | state: empty, uploading, attached, failed · file · onRetry |
| Date picker sheet | DateRangeSheet | from, to, workingDays, onApply |

Master components live in section 02 · Design System. Screens are drawn layers that match them, not linked instances. See board 4, known limits.
