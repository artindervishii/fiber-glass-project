# Responsive layouts

Section 17 draws five widths of the product. Breakpoints in ../tokens.json: 1440, 1280, 768, 390. Desktop 1440 is the reference (the other sections). Screens: screens/17-responsive-layouts/.

| Width | Frames | Navigation | Page |
|---|---|---|---|
| 1280 (laptop) | Dashboard | 64 px icon-only sidebar rail, labels hidden | Content 1216 px wide; the same cards and tables as 1440 |
| 768 (tablet) | Dashboard, Leave requests | No sidebar: a 56 px top bar with the page title, notification count and avatar; navigation moves behind the menu (the drawer itself is drawn at 390 only) | One column; tables keep fewer columns (Employee, Request, Check) and filters collapse to a “Filters” button; KPI cards become a status strip |
| 390 (mobile) | Approvals, Leave request, Correction review, Attendance, Menu | 56 px top bar; “Menu” is a 300 px drawer from the left over a scrim | Approvals are tabs (Leave 7 · Corrections 5 · Timesheets 31) with cards and Approve / Details; review screens have a 77 px bottom action bar (Reject, Approve); attendance is a list with a status strip |

The mobile frames are for supervisors who approve from the phone; they do not replace the employee mobile app. Only these screens are drawn at 390: everything else is desktop and tablet.

## Copy of the responsive frames

### Responsive · Laptop 1280 · Dashboard

- Good morning, Sabine | Friday, 27 November 2026 · Week 48 | Add employee | Review requests | New project | Send announcement
- Workforce right now | Live · updated 10:42 | Open attendance
- Active employees
- in 6 crews
- Working
- 67 % of staff
- On break
- in 5 crews
- Not started
- 1 past start
- On leave
- incl. 2 sick
- Absent
- no record
- On site by crew
- Crew 1 | 6 / 8 | Crew 2 | 6 / 8 | Crew 3 | 6 / 7 | Crew 4 | 7 / 8 | Crew 5 | 7 / 9 | Crew 6 | 5 / 8
- Hours recorded today | 122:05 | h | 37 employees clocked in | Overtime this week | 46:30 | h | +3:10 vs last week
- Pending leave requests | 7 | Oldest waiting 3 days | Pending time corrections | 5 | 2 submitted today
- Needs attention | 17 open | 7 leave requests waiting | Oldest from Tue, 24 Nov · 1 staffing conflict | 5 time corrections waiting | 2 submitted today | 2 forgotten clock-outs | Thu, 26 Nov · Arben Krasniqi, Kujtim Rama | 1 missing attendance record | Dragan Ilić · scheduled 07:00, no clock-in | 1 unusually long session | Sven Richter · 11:20 on Wed, 25 Nov | 1 device not synchronised | Agim Shala · last sync Thu, 15:31
- Hours this week | Week 48 · recorded vs contracted
- 1,482:35
- of 1,915:00 h contracted
- Mon – Thu complete · Friday still running
- Mon 23
- Tue 24
- Wed 25
- Thu 26
- Fri 27
- Sat 28
- Sun 29
- Recorded | Today, in progress | Contracted 383 h per day

### Responsive · Tablet 768 · Dashboard

- Dashboard | 12 | SK
- Good morning, Sabine | Friday, 27 November 2026 · Week 48 | Review requests
- Workforce right now | 48 active employees · live 10:42
- Working | 32 | On break | 5 | Not started | 4 | On leave | 6 | Absent | 1
- Hours recorded today | 122:05 | h | 37 employees clocked in | Overtime this week | 46:30 | h | +3:10 vs last week
- Pending leave requests | 7 | Oldest waiting 3 days | Pending time corrections | 5 | 2 submitted today
- Needs attention | 17 open
- 7 leave requests waiting | Oldest from Tue, 24 Nov · 1 staffing conflict
- 5 time corrections waiting | 2 submitted today
- 2 forgotten clock-outs | Thu, 26 Nov · Arben Krasniqi, Kujtim Rama
- 1 missing attendance record | Dragan Ilić · scheduled 07:00, no clock-in
- 1 unusually long session | Sven Richter · 11:20 on Wed, 25 Nov
- 1 device not synchronised | Agim Shala · last sync Thu, 15:31

### Responsive · Tablet 768 · Leave requests

- Leave | 12 | SK
- Leave Management | 7 requests waiting · oldest from Tue, 24 Nov | Calendar
- Pending | 7 | Approved | 23 | Rejected | 3 | All
- Search employee | Filters
- Employee | Request | Check
- BH | Besnik Hoxha | Crew 4 | 21 Dec – 31 Dec 2026 | Annual leave · 8 working days | Conflict
- AK | Arben Krasniqi | Crew 4 | Fri, 4 Dec 2026 | Annual leave · 1 working day
- JW | Jonas Weber | Crew 1 | 26 Nov – 27 Nov 2026 | Sick leave · 2 working days | Certificate
- VG | Valon Gashi | Crew 3 | 7 Dec – 11 Dec 2026 | Annual leave · 5 working days
- PN | Piotr Nowak | Crew 5 | 14 Dec – 18 Dec 2026 | Unpaid leave · 5 working days
- DI | Dragan Ilić | Crew 2 | 28 Dec 2026 – 8 Jan 2027 | Annual leave · 8 working days
- LH | Lukas Hoffmann | Crew 6 | Fri, 11 Dec 2026 | Other leave · 1 working day

### Responsive · Mobile 390 · Approvals

- Approvals | 12
- Leave 7
- Corrections 5
- Timesheets 31
- BH | Besnik Hoxha | Crew 4 · Fiber Splicer
- Annual leave · 21 – 31 Dec
- 8 working days · 1 day left afterwards
- Crew 4 below minimum on 23 and 24 Dec
- Approve | Details
- AK | Arben Krasniqi | Crew 4 · Fiber Technician
- Annual leave · Fri, 4 Dec
- 1 working day · 5 days left afterwards
- Approve | Details
- JW | Jonas Weber | Crew 1 · Civil Works Technician
- Sick leave · 26 – 27 Nov
- 2 working days · certificate uploaded
- Approve | Details

### Responsive · Mobile 390 · Leave request

- Leave request | 12
- BH | Besnik Hoxha | Crew 4 · FG-2038 | Pending
- Type | Annual leave
- Dates | 21 – 31 Dec 2026
- Working days | 8
- Note | “Family visit.”
- Below minimum crew on 2 days
- Wed, 23 and Thu, 24 Dec: 5 of 8 on site.
- Crew 4 on site if approved
- 21 | 6 | 22 | 6 | 23 | 5 | 24 | 5 | 28 | 6 | 29 | 6 | 30 | 6 | 31 | 6
- Minimum crew 6 · Fri, 25 Dec is a public holiday
- Leave balance 2026
- Remaining now | 9 days
- This request | − 8 days
- After approval | 1 day
- Reject | Approve

### Responsive · Mobile 390 · Correction review

- Time correction | 12
- AK | Arben Krasniqi | Crew 4 · Thu, 26 Nov 2026 | Pending
- Original | Requested | Change
- Start | 07:05 | 07:05 | —
- End | 17:50 | 15:50 | −2:00
- Break | 0:45 | 0:45 | —
- Total | 10:00 | 8:00 | −2:00
- Reason
- “I left the site at 15:50 together with the crew
- and forgot to stop the timer.”
- Context
- Crew clock-outs | 15:48 · 15:52 · 16:10
- Auto-stop | 17:50 · 10-hour check
- Week 48 total | 37:30 | 35:30
- Reject | Approve

### Responsive · Mobile 390 · Attendance

- Attendance | 12
- Workforce right now | 10:42
- Working | 32 | Break | 5 | Not started | 4 | Leave | 6 | Absent | 1
- Search employee | Crew
- AK | Arben Krasniqi | Crew 4 · since 07:12 · 3:15 | Working
- BH | Besnik Hoxha | Crew 4 · since 07:08 · 3:04 | On break
- MV | Markus Vogel | Crew 4 · since 06:58 · 3:29 | Working
- DI | Dragan Ilić | Crew 2 · 3:42 late | Not started
- AS | Agim Shala | Crew 3 · last sync Thu 15:31 | Pending sync
- JW | Jonas Weber | Crew 1 · sick leave | On leave

### Responsive · Mobile 390 · Menu

- Dashboard | 12
- fiberglass-aa
- Overview
- Dashboard
- Attendance
- Workforce
- Employees
- Teams
- Working Hours
- Time Corrections | 5
- Leave Management | 7
- Leave Calendar
- Operations
- Projects & Job Sites
- Notifications
- Administration
- Reports & Exports
- Audit Log
- Settings
- SK | Sabine Krüger | Administrator
