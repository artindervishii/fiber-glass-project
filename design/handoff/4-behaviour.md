# Developer handoff · 4 · Behaviour, states, flows, known limits

Source: Lindi node `1:19700`, document revision 167.

What the screens do, in the order a developer needs it. Every rule here is shown on a screen in this file.

## Time tracking

- **Start Work is one tap.** The app takes one GPS fix, usually in 2 to 5 seconds, then starts the timer.
- The Work started sheet closes by itself after 3 seconds. Undo on the sheet discards the start.
- Location is saved once at start and once at stop. Nothing is tracked in between.
- The timer is computed from the saved start time. It survives closing the app and losing signal.
- Start Break and Resume Work are one tap each. A break under 1 minute is discarded.
- Stop Work always asks for confirmation. Keep working returns to the timer.
- After 6 hours without a break, a banner asks for the 30-minute break.
- Past 8:00 the hero shows an overtime chip. Thirty minutes before 10:00 a warning appears.
- At 10:00 the Still working? sheet opens. With no answer the timer stops at midnight.
- A missed stop appears on Home the next morning. Starting the new day is not blocked.

## Location and connectivity

- **No GPS fix at start.** Try again, or Start and flag for review. The supervisor confirms the site.
- **No GPS fix at stop.** The stop is saved without a location and flagged for the supervisor.
- **Permission off.** A sheet shows the three steps and an Open Settings button.
- **Offline.** Every action still works. Entries are stored on the device, marked Saved on device.
- When the connection returns: Waiting to sync, then Synced. No action needed from the worker.
- After three failed tries: Sync failed, with Try again and Contact support. Nothing is deleted.
- A server error shows a full-screen message with Try again and a reference code.
- The lock screen shows the running timer with Break, Resume and Stop. Stop opens the app to confirm.
- Reopening the app during a session shows a toast for 3 seconds: Welcome back.

## Hours, leave, notifications, profile

- A correction suggests the end time from the crew’s clock-out. Reasons are one-tap chips, no typing.
- Corrections and leave stay Pending until the supervisor decides. The worker is notified.
- A rejected correction offers Request again with the supervisor’s time.
- Leave days come from the company calendar. Weekends and public holidays do not count.
- Not enough balance: the form offers a shorter range, or the extra days as unpaid leave.
- Sick leave takes a certificate as photo or PDF up to 10 MB, now or later from the request.
- A pending request can be cancelled from its details, after a confirmation dialog.
- Each notification opens the screen it is about. Mark all read clears the unread dots.
- Language and appearance change at once. Log out asks for confirmation.
- There is no registration. Accounts are created by the company.

## Home is a state machine

| State | Chip | Hero value | Buttons | Goes to |
| --- | --- | --- | --- | --- |
| notWorking | Not working | 0:00, Text/On Brand Idle | Start Work | starting |
| starting | Starting | 0:00, idle | Getting your location… (disabled) | working · gpsError |
| working | Working, green dot | hh:mm:ss, white | Start Break · Stop Work | onBreak · stopConfirm |
| onBreak | On break | Break timer on orange hero | Resume Work · Stop Work | working · stopConfirm |
| stopConfirm | Sheet over working | Summary of the day | Confirm Stop Work · Keep working | completed · working |
| completed | Result screen | Day total, h:mm | Back to Home · View today’s details | dayCompleted |
| dayCompleted | Completed | Day total, h:mm | Start another session | starting |

**Flags add a banner, chip or sheet without changing the state:**

offline · breakDue at 6 h · overtime past 8 h · nearLimit at 9:30 · limitCheck at 10 h · missedStopYesterday.

## Form states · where each one is drawn

| Form | Validation | Loading | Success | Error |
| --- | --- | --- | --- | --- |
| Sign in | Section 03, validation | Section 03, signing in | Home | Section 03, invalid credentials |
| Leave request | Section 16, validation | Section 16, sending | Section 06, submitted | Section 09, not enough balance |
| Certificate upload | File type and size | Section 06, uploading | Section 06, attached | Section 09, upload failed |
| Time correction | Section 16, validation | Button loading state | Section 05, submitted | Section 12, rejected |
| Start work | None | Section 04, locating | Section 04, work started | Section 09, GPS and permission |
| Stop work | None | Button loading state | Section 04, completed | Section 12, saved on device |

Any request can also fail with no connection or a server error. Both are in section 09.

Offline, a submit is queued and the confirmation says Saved on your device.

## Motion and haptics

- **Same-screen change.** Dissolve, 200 ms.
- **Drill in and back.** Push left and push right, 250 ms.
- **Sheets and dialogs.** Move in from below, 250 ms. Scrim fades in 200 ms.
- **Tabs.** Switch instantly.
- **Toast.** Slides down in 200 ms, stays 3000 ms, fades out.
- **Timer.** Updates every second. Digits do not animate.
- **Reduce motion.** Replace push and move with dissolve.
- **Haptics.** Light on press. Success on start, stop, submit. Warning on errors and the 10-hour check.

## Prototype flows

| # | Flow |
| --- | --- |
| 1 | Sign in |
| 2 | Start work |
| 3 | Break and stop work |
| 4 | Hours and correction |
| 5 | Leave request |
| 6 | Notifications |
| 7 | Profile and settings |
| 8 | Break reminder after 6 hours |
| 9 | Overtime and 10-hour check |
| 10 | Lock screen and reopening the app |
| 11 | Stop work with no signal |
| 12 | Rejected correction |

Start points and steps are on the flow map in section 11. Full interaction data: `../flows.json`.

## Known limits of this file

- **Screens are drawings.** They match the master components but are not linked instances.
- **Values are not bound.** Colours and type on screens equal the tokens but are plain values.
- **Dark mode** is drawn for 11 key screens. All others follow the same token pairs.
- **German and Albanian** are drawn for six key screens each. Albanian needs native review.
- **Screen sizes** are proven on a sample of screens, not on every screen.
- **Unlinked on purpose:** Call, Retake and Add page leave the app or open the camera.
- **Not designed:** tablet, landscape, the supervisor’s side, account creation.
- **Ignore Lindi’s built-in “ds:” variables and Heading / Body text styles.** They are unused.
- Use only the “fiberglass-aa” collections and the “FG/” text styles.
