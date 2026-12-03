# System states

Section 16 draws what the platform does when something is not normal. Each state keeps the page chrome and replaces or overlays one region. Screens: screens/16-system-states/.

## State · Loading

`1:72036` · `16-system-states/state-loading.jpg`

- Employees | Export | Add employee
- All | Active | Invited | Inactive
- Search name, ID or email | Loading employees…
- Employee | ID | Job role | Team | Supervisor | Employment | Weekly | Today

## State · No search results

`1:72690` · `16-system-states/state-no-search-results.jpg`

- Employees | 48 active · 2 invited · 5 inactive | Export | Add employee
- All | 55 | Active | 48 | Invited | 2 | Inactive | 5
- krasnici | Team: | Crew 3 | Attendance: | On leave | Clear all | Columns
- 0 of 48 employees
- No employees match “krasnici”
- No one in Crew 3 who is on leave today has this name. Check
- the spelling or remove a filter. Inactive employees are on their
- own tab.
- Clear search and filters | Search all 55 employees

## State · Data could not be loaded

`1:67961` · `16-system-states/state-data-could-not-be-loaded.jpg`

- Connection problem
- Last successful update at 10:36. Figures on other pages may be a few minutes old.
- Status page
- Timesheets could not be loaded
- The server did not answer in time. Nothing was changed and
- no hours are lost: the mobile app keeps recording. Try again
- in a moment.
- Try again | Copy error details
- Error 503 · request 7f3a-22c1 · 27 Nov 2026, 10:42:18

## State · Permission denied

`1:69566` · `16-system-states/state-permission-denied.jpg`

- You do not have access to the Audit Log
- The audit log is limited to administrators. Your role lets you
- work with attendance, hours and requests of your own teams.
- Signed in as Markus Vogel
- Supervisor · Crew 1 and Crew 4
- Back to Dashboard | Ask an administrator

## State · Unsynchronised attendance

`1:71414` · `16-system-states/state-unsynchronised-attendance.jpg`

- 30 | Working | 5 | On break | 3 | Not started | 0 | Finished | 6 | On leave | 1 | Absent | 0 | No clock-out | 3 | Pending sync
- 3 devices have not synchronised since yesterday
- Their entries for today are still on the phones. Totals on this page are provisional until the devices connect.
- Send reminder
- Show affected
- KR | Kujtim Rama | FG-2063 | Crew 1 | Leipzig-Gohlis · Lot 4 | — | — | — | — | Pending sync | Thu 16:02
- LH | Lukas Hoffmann | FG-2052 | Crew 6 | Leipzig-Gohlis · Lot 2 | — | — | — | — | Pending sync | Thu 16:40
- 1 – 8 of 48 employees | 8 per page | 1 | 2 | 3 | 4

## State · Record changed elsewhere

`1:72866` · `16-system-states/state-record-changed-elsewhere.jpg`

- This request was already decided | The page you see is out of date
- Approved by Katrin Schulz
- HR Manager · today 10:50 · 2 minutes ago
- Approved
- You opened this request before it was decided. Your approval was not saved, so nothing was decided twice.
- Request | Besnik Hoxha · 21 – 31 Dec 2026
- Your action | Approve · not applied
- Current status | Approved · note “Cover by Crew 5”
- Close | Reload request

## States · Empty, failure and success panels

`1:68183` · `16-system-states/states-empty-failure-and-success-panels.jpg`

- No employees · first run
- Add your first employee
- Employees get an invitation to the mobile app. Their hours,
- breaks and leave appear here as soon as they clock in.
- Add employee | Import from a file
- No pending requests
- All requests are decided
- There is nothing waiting for you. New leave and correction
- requests from the mobile app show up here.
- Show decided requests
- No attendance records
- No attendance on Sun, 29 Nov 2026
- Nobody was scheduled on this day and no clock-ins were
- recorded. Pick another day or remove the filters.
- Go to Friday, 27 Nov | Clear filters
- No assigned projects
- Crew 7 has no project yet
- Employees of this team cannot pick a job site in the
- mobile app until a project is assigned.
- Assign a project
- Approval failed
- 2 of 8 timesheets were not approved
- Six were approved and locked. Two changed while you were working.
- LB | Luan Berisha | New correction request received at 10:44 | Open
- AS | Agim Shala | Device synchronised: Thursday now has an entry | Open
- Try again for these 2 | Skip
- Export failed
- Export failed
- The file for “Project working hours” could not be created.
- Report | Project working hours · FTTH Leipzig-Gohlis
- Reason | Too many rows for one sheet (5,214 entries × 3 sites)
- Suggestion | Export by month, or choose CSV
- Change settings | Try again
- Successful and failed actions · toasts
- 8 timesheets approved and locked
- Undo
- Leave approved · Besnik Hoxha has 1 day left
- Undo
- Changes saved
- Could not save · check your connection
- Retry
- Session expired while working
- Your session has expired | Signed out after 30 minutes without activity
- Your work is kept
- The note you were writing is restored after you sign in.
- Password
- Enter your password
- Sign out | Sign in again

## Patterns to keep

- Errors never lose work: the failure copy says what was and was not changed (“Nothing was changed and no hours are lost: the mobile app keeps recording.”) and shows an error number, a request id and the time so support can find it (“Error 503 · request 7f3a-22c1 · 27 Nov 2026, 10:42:18”). Map the request id to the API problem `reference`; “Copy error details” copies it.
- A stale write is rejected, not merged: the dialog explains the action “was not applied” and offers “Reload request”.
- Permission screens say which role is signed in and what it can do, with a way back and a way to ask (“Back to Dashboard”, “Ask an administrator”).
- Bulk actions report per item: “2 of 8 timesheets were not approved” with the reason per employee and “Try again for these 2” / “Skip”.
- Success is a toast with Undo where the action can be undone (timesheet approval, leave approval); failures use a toast with Retry.
