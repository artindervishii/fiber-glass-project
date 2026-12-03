# Design system, written out

Everything the Design System boards say, as text. Images: components/boards and components/cards; outlines next to them; token values: ../tokens.json and ../text-styles.json. Lindi has no handoff or annotation text for this page (get_handoff returns nothing), so the copy below is read from the board layers.

## Buttons

### Buttons

`1:67393` · board Design System · Buttons and forms · image `cards/buttons-and-forms/buttons.jpg` · outline `cards/buttons-and-forms/buttons.json`

- Buttons
- One primary action per view · success and danger only for decisions · tonal danger for reject next to approve
- Default | Hover | Pressed | Focus | Disabled | Loading
- Primary | Save changes | Save changes | Save changes | Save changes | Save changes | Save changes
- Secondary | Export | Export | Export | Export | Export | Export
- Ghost | Cancel | Cancel | Cancel | Cancel | Cancel | Cancel
- Success | Approve | Approve | Approve | Approve | Approve | Approve
- Danger | Deactivate | Deactivate | Deactivate | Deactivate | Deactivate | Deactivate
- Danger tonal | Reject | Reject | Reject | Reject | Reject | Reject
- Sizes and icons | Small 28 | Default 32 | Large 40 | Add employee | New

## Forms

### Text fields, select and search

`1:67568` · board Design System · Buttons and forms · image `cards/buttons-and-forms/text-fields-select-and-search.jpg` · outline `cards/buttons-and-forms/text-fields-select-and-search.json`

- Text fields, select and search
- Height 36 in forms, 32 in filter bars · label above · helper or error text below · border contrast 3:1
- Default
- Job title
- Select or type
- Filled
- Fiber Technician
- Focus
- Fiber Techn
- Error
- Employee ID
- FG-2041
- This ID is already in use
- Disabled
- Supervisor
- Markus Vogel
- Filled in from the team
- With unit
- Contracted weekly hours
- Full time is 40 hours
- Select
- Team
- Crew 4 · Splicing
- Search
- kras
- Message to the employee
- The site log shows the crew leaving at 17:10.
- Please check the time and send the request again.
- Required · 96 of 500 characters

### Selection controls and menu

`1:67641` · board Design System · Buttons and forms · image `cards/buttons-and-forms/selection-controls-and-menu.jpg` · outline `cards/buttons-and-forms/selection-controls-and-menu.json`

- Selection controls and menu
- Toggles save at once · checkboxes and radios need a Save button
- Checkbox | Off | On | Mixed | Disabled
- Radio | Off | On
- Toggle | Off | On
- Segmented | Week | Month
- Filter chips | Team | Team: | Crew 4 | Add filter
- Select menu
- Crew 3 · Cable blowing
- Crew 4 · Splicing
- Crew 5 · House connections
- Crew 6 · Surface restoration

### Date range picker and file upload

`1:67725` · board Design System · Buttons and forms · image `cards/buttons-and-forms/date-range-picker-and-file-upload.jpg` · outline `cards/buttons-and-forms/date-range-picker-and-file-upload.json`

- Date range picker and file upload
- European dates (DD.MM.YYYY), week starts Monday, presets on the left
- 01.11.2026 – 30.11.2026
- Today
- This week
- This month
- Last month
- This quarter
- Custom
- November 2026
- M | T | W | T | F | S | S
- 2 | 3 | 4 | 5 | 6 | 7 | 8
- 9 | 10 | 11 | 12 | 13 | 14 | 15
- 16 | 17 | 18 | 19 | 20 | 21 | 22
- 23 | 24 | 25 | 26 | 27 | 28 | 29
- Drop files here or browse
- PDF, JPG or PNG · up to 10 MB
- Safety-instruction-2026.pdf
- Employment-contract.pdf
- 412 KB · uploaded
- Scan-0042.tiff
- File type is not supported

## Data Tables

### Data table · anatomy

`1:74492` · board Design System · Data tables · image `cards/data-tables/data-table-anatomy.jpg` · outline `cards/data-tables/data-table-anatomy.json`

- Data table · anatomy
- Filter bar, header with sort, rows, pagination · one component with slots for cells
- Search name, ID or email | Team | Status: | Active | Add filter | Columns | Export
- Employee | Job role | Team | Week 48 | Status
- AK | Arben Krasniqi | FG-2041 | Fiber Technician | Crew 4 | 37:30 | Working
- BH | Besnik Hoxha | FG-2038 | Fiber Splicer | Crew 4 | 35:40 | On break
- MV | Markus Vogel | FG-1015 | Site Supervisor | Crew 4 | 37:05 | Working
- JW | Jonas Weber | FG-2027 | Civil Works Technician | Crew 1 | 24:15 | On leave
- 1 – 4 of 48 employees | 25 per page | 1 | 2 | 3 | 4
- Header 36 | · 12/16 medium · sticky | Row 48 | · hover Surface/Subtle | Selected | · Accent/Subtle | Numbers | · right aligned, tabular | Row click | · opens the record | Row menu | · secondary actions

### Bulk actions, columns, sorting

`1:74673` · board Design System · Data tables · image `cards/data-tables/bulk-actions-columns-sorting.jpg` · outline `cards/data-tables/bulk-actions-columns-sorting.json`

- Bulk actions, columns, sorting
- The bulk bar floats above the table while rows are selected
- 3 selected
- Approve
- Request clarification
- Export
- Columns | Employee | Employee ID | Job role | Team | Supervisor | Weekly hours | Status | Reset to default | Sort by | Name A to Z | Name Z to A | Team | Hours, highest first

### Cell types

`1:74760` · board Design System · Data tables · image `cards/data-tables/cell-types.jpg` · outline `cards/data-tables/cell-types.json`

- Cell types
- Use the same cell for the same kind of data on every page
- Person | AK | Arben Krasniqi | FG-2041
- Two lines | Georg-Schumann-Straße 118 | Clock-in 07:12 · ±8 m
- Number | 1,482:35
- Change | 10:00 | 8:00
- Status | Working | Pending | Missing clock-out
- Progress | 255 / 320 h
- Actions | Review
- Empty value | —

### Density

`1:74886` · board Design System · Data tables · image `cards/data-tables/density.jpg` · outline `cards/data-tables/density.json`

- Density
- Three row heights
- Default · 48 | Directories and inboxes, two-line cells
- Timesheet · 44 | Weekly grid with 28 px day cells
- Compact · 40 | Tables inside cards and drawers

## States

### Loading skeleton

`1:68768` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/loading-skeleton.jpg` · outline `cards/charts-calendar-and-states/loading-skeleton.json`

- Loading skeleton
- Shape of the content, no spinner for lists

### Empty state

`1:68788` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/empty-state.jpg` · outline `cards/charts-calendar-and-states/empty-state.json`

- Empty state
- Icon tile, one sentence, one action
- All requests are decided
- New requests from the mobile app
- show up here.
- Show decided requests

### Error state

`1:68803` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/error-state.jpg` · outline `cards/charts-calendar-and-states/error-state.json`

- Error state
- What happened, that data is safe, how to retry
- Timesheets could not be loaded
- Nothing was changed. Try again.
- Try again | Copy details

### Table states

`1:74819` · board Design System · Data tables · image `cards/data-tables/table-states.jpg` · outline `cards/data-tables/table-states.json`

- Table states
- Loading, empty and error use the table frame so the page does not jump
- Loading
- Employee | Team | Hours
- No results
- No employees match the filters
- Remove a filter or search for another name.
- Clear filters
- Failed
- The list could not be loaded
- Nothing was changed. Try again in a moment.
- Try again

## Navigation

### Sidebar

`1:70957` · board Design System · Navigation and overlays · image `cards/navigation-and-overlays/sidebar.jpg` · outline `cards/navigation-and-overlays/sidebar.json`

- Sidebar
- Components “Sidebar / …” in 13 variants · 256 wide, 64 collapsed
- Default | Hover | Active | With counter | 7 | Groups | 4 groups · 13 destinations | Active item | Navy lift, cyan icon and marker | Counters | Only where a decision is waiting | Collapsed | Icons with tooltip, dot for counters | Footer | Mobile sync state, collapse

### Top bar, breadcrumbs, tabs

`1:71002` · board Design System · Navigation and overlays · image `cards/navigation-and-overlays/top-bar-breadcrumbs-tabs.jpg` · outline `cards/navigation-and-overlays/top-bar-breadcrumbs-tabs.json`

- Top bar, breadcrumbs, tabs
- Component “Top bar actions / Light · Dark” · breadcrumbs show at most three levels
- Workforce | Employees | Arben Krasniqi
- Search or jump to…
- Ctrl K
- New | 12 | EN | SK | Sabine Krüger | Administrator
- Overview | Attendance | Corrections | 1 | Documents

## Overlays

### Dialog, drawer, menu, tooltip

`1:71071` · board Design System · Navigation and overlays · image `cards/navigation-and-overlays/dialog-drawer-menu-tooltip.jpg` · outline `cards/navigation-and-overlays/dialog-drawer-menu-tooltip.json`

- Dialog, drawer, menu, tooltip
- Dialogs for decisions and destructive actions · drawers for quick review without leaving the list
- Deactivate Arben Krasniqi? | FG-2041 · Crew 4
- He can no longer sign in to the mobile app. Timesheets
- and documents are kept.
- Cancel | Deactivate employee
- Working session
- Close | Open full entry
- Edit | E
- Reset password
- Open timesheet
- Deactivate
- Working Hours
- Recorded at clock-in · ±8 m

### Toasts and banners

`1:71139` · board Design System · Navigation and overlays · image `cards/navigation-and-overlays/toasts-and-banners.jpg` · outline `cards/navigation-and-overlays/toasts-and-banners.json`

- Toasts and banners
- Toasts confirm an action and offer Undo · banners stay until the cause is gone
- 8 timesheets approved and locked | Undo | Export ready · 912 rows | Download | Could not save · check your connection | Retry | Week 47 is complete | 31 timesheets are ready for approval. | Below minimum crew on 2 days | Crew 4 would have 5 of 8 on site. | Connection problem | Last successful update at 10:36. | 8 timesheets approved | Week 47: 22 of 48 approved.

## Status Badges

### Status badges

`1:71192` · board Design System · Navigation and overlays · image `cards/navigation-and-overlays/status-badges.jpg` · outline `cards/navigation-and-overlays/status-badges.json`

- Status badges
- Colour plus icon or dot, never colour alone
- Attendance
- Working | On break | Not started | Finished | On leave | Absent | Missing clock-out | Pending sync
- Requests and approval
- Pending | Approved | Rejected | Cancelled | Clarification requested | Returned | Locked
- Employees and projects | Active | Invited | Inactive | Planning | On hold | Completed | Archived | Messages and exports | Sent | Scheduled | Draft | Ready | Failed | Synced

## Charts

### Bar chart with reference line

`1:68433` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/bar-chart-with-reference-line.jpg` · outline `cards/charts-calendar-and-states/bar-chart-with-reference-line.json`

- Bar chart with reference line
- Recorded hours vs contracted · today in cyan
- Mon 23
- Tue 24
- Wed 25
- Thu 26
- Fri 27

### Line and area

`1:68464` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/line-and-area.jpg` · outline `cards/charts-calendar-and-states/line-and-area.json`

- Line and area
- Attendance rate · last point marked
- 2 Nov
- 9 Nov
- 16 Nov

### Horizontal bars and status bar

`1:68484` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/horizontal-bars-and-status-bar.jpg` · outline `cards/charts-calendar-and-states/horizontal-bars-and-status-bar.json`

- Horizontal bars and status bar
- Team hours vs contract · workforce by status
- Crew 1 | 252 / 320 h
- Crew 2 | 248 / 315 h
- Crew 3 | 218 / 280 h
- Crew 4 | 255 / 320 h
- Working | On break | Not started | On leave | Absent

## Calendar

### Timesheet day cells

`1:68531` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/timesheet-day-cells.jpg` · outline `cards/charts-calendar-and-states/timesheet-day-cells.json`

- Timesheet day cells
- One cell per employee and day
- 8:05 | Complete | 9:40 | Overtime | 10:00 | Pending correction | Missing entry | AL | Leave | SL | Sick leave | PH | Public holiday | 3:15 | Running today

### Month calendar

`1:68568` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/month-calendar.jpg` · outline `cards/charts-calendar-and-states/month-calendar.json`

- Month calendar
- Presence on the employee profile
- M | T | W | T | F | S | S
- 2 | 3 | 4 | 5 | 6 | 7 | 8
- 9 | 10 | 11 | 12 | 13 | 14 | 15
- 16 | 17 | 18 | 19 | 20 | 21 | 22
- 23 | 24 | 25 | 26 | 27 | 28 | 29

### Leave timeline

`1:68660` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/leave-timeline.jpg` · outline `cards/charts-calendar-and-states/leave-timeline.json`

- Leave timeline
- Approved, pending, sick and unpaid bars on the leave calendar
- AK | Arben Krasniqi | Annual · approved
- BH | Besnik Hoxha | Pending
- LH | Leon Hartmann | Sick
- PN | Piotr Nowak | Unpaid

### Availability cells

`1:68753` · board Design System · Charts, calendar and states · image `cards/charts-calendar-and-states/availability-cells.jpg` · outline `cards/charts-calendar-and-states/availability-cells.json`

- Availability cells
- Crew on site per day
- 8/8 | 7/8 | 7/8 | 5/8
- Full crew · approved leave · with pending · below minimum

## Button matrix (component masters)

| Master | Size | Radius | Fill | Stroke | Text | Effects |
|---|---|---|---|---|---|---|
| Danger / Default | 98×32 | 6 | Admin/Status/Danger (#DC2626) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Danger / Disabled | 98×32 | 6 | Admin/Status/Danger (#DC2626) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Danger / Focus | 98×32 | 6 | Admin/Status/Danger (#DC2626) | none | Admin/Inverse/Text (#FFFFFF) | 0/0/0 spread 2 #FFFFFF; 0/0/0 spread 4 #00C2E8 |
| Danger / Hover | 98×32 | 6 | Admin/Status/Danger Text (#B91C1C) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Danger / Loading | 120×32 | 6 | Admin/Status/Danger (#DC2626) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Danger / Pressed | 98×32 | 6 | no token (#991B1B) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Danger tonal / Default | 69×32 | 6 | Admin/Status/Danger Subtle (#FEE2E2) | none | Admin/Status/Danger Text (#B91C1C) | none |
| Danger tonal / Disabled | 69×32 | 6 | Admin/Status/Danger Subtle (#FEE2E2) | none | Admin/Status/Danger Text (#B91C1C) | none |
| Danger tonal / Focus | 69×32 | 6 | Admin/Status/Danger Subtle (#FEE2E2) | none | Admin/Status/Danger Text (#B91C1C) | 0/0/0 spread 2 #FFFFFF; 0/0/0 spread 4 #00C2E8 |
| Danger tonal / Hover | 69×32 | 6 | no token (#FBD0D0) | none | Admin/Status/Danger Text (#B91C1C) | none |
| Danger tonal / Loading | 91×32 | 6 | Admin/Status/Danger Subtle (#FEE2E2) | none | Admin/Status/Danger Text (#B91C1C) | none |
| Danger tonal / Pressed | 69×32 | 6 | no token (#F7B7B7) | none | Admin/Status/Danger Text (#B91C1C) | none |
| Ghost / Default | 69×32 | 6 | none | none | Admin/Text/Secondary (#3F4C5F) | none |
| Ghost / Disabled | 69×32 | 6 | none | none | Admin/Text/Secondary (#3F4C5F) | none |
| Ghost / Focus | 69×32 | 6 | none | none | Admin/Text/Secondary (#3F4C5F) | none |
| Ghost / Hover | 69×32 | 6 | Admin/Surface/Sunken (#EDF1F6) | none | Admin/Text/Secondary (#3F4C5F) | none |
| Ghost / Loading | 91×32 | 6 | none | none | Admin/Text/Secondary (#3F4C5F) | none |
| Ghost / Pressed | 69×32 | 6 | Admin/Border/Default (#E1E6EE) | none | Admin/Text/Secondary (#3F4C5F) | none |
| Primary / Default | 112×32 | 6 | Admin/Action/Primary (#0B1426) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Primary / Disabled | 112×32 | 6 | Admin/Action/Primary (#0B1426) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Primary / Focus | 112×32 | 6 | Admin/Action/Primary (#0B1426) | none | Admin/Inverse/Text (#FFFFFF) | 0/0/0 spread 2 #FFFFFF; 0/0/0 spread 4 #00C2E8 |
| Primary / Hover | 112×32 | 6 | no token (#1F2D48) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Primary / Loading | 134×32 | 6 | Admin/Action/Primary (#0B1426) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Primary / Pressed | 112×32 | 6 | no token (#050B17) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Secondary / Default | 69×32 | 6 | Admin/Surface/Default (#FFFFFF) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | none |
| Secondary / Disabled | 69×32 | 6 | Admin/Surface/Default (#FFFFFF) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | none |
| Secondary / Focus | 69×32 | 6 | Admin/Surface/Default (#FFFFFF) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | 0/0/0 spread 2 #FFFFFF; 0/0/0 spread 4 #00C2E8 |
| Secondary / Hover | 69×32 | 6 | Admin/Surface/Subtle (#F8FAFC) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | none |
| Secondary / Loading | 91×32 | 6 | Admin/Surface/Default (#FFFFFF) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | none |
| Secondary / Pressed | 69×32 | 6 | Admin/Surface/Sunken (#EDF1F6) | Admin/Border/Strong (#C5CEDB) | Admin/Text/Primary (#0B1426) | none |
| Success / Default | 77×32 | 6 | Admin/Status/Success (#15803D) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Success / Disabled | 77×32 | 6 | Admin/Status/Success (#15803D) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Success / Focus | 77×32 | 6 | Admin/Status/Success (#15803D) | none | Admin/Inverse/Text (#FFFFFF) | 0/0/0 spread 2 #FFFFFF; 0/0/0 spread 4 #00C2E8 |
| Success / Hover | 77×32 | 6 | no token (#126B34) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Success / Loading | 99×32 | 6 | Admin/Status/Success (#15803D) | none | Admin/Inverse/Text (#FFFFFF) | none |
| Success / Pressed | 77×32 | 6 | no token (#0F5A2B) | none | Admin/Inverse/Text (#FFFFFF) | none |

Focus is drawn the same on the variants checked (Primary, Secondary, Danger): a 2 px white ring, then a 4 px Brand/Fiber Cyan ring. Sizes, fills and strokes of every state are in the table above.
