# Status badges

28 component masters `Status badge / <group> / <state>` (components/masters/status-badge-*.json). Every badge is a 22 px high pill, radius 6, a 6 px dot and an FGA/Label text; the group decides the vocabulary, the colour family decides the meaning: Success green, Warning orange, Danger red, Accent cyan, Violet (sick leave), Neutral grey. Fill is a Subtle token; dot and text use the matching Text token.

| Group / state | Label | Fill | Text | Dot | Size |
|---|---|---|---|---|---|
| Approval / Approved | Approved | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | none | 87×22 |
| Approval / Cancelled | Cancelled | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | Admin/Text/Secondary (#3F4C5F) | 88×22 |
| Approval / Clarification requested | Clarification requested | Admin/Accent/Subtle (#E0F7FC) | Admin/Accent/Strong (#006C87) | none | 186×22 |
| Approval / Locked | Locked | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | none | 74×22 |
| Approval / Pending | Pending | Admin/Status/Warning Subtle (#FFF1DD) | Admin/Status/Warning Text (#B45309) | Admin/Status/Warning Text (#B45309) | 75×22 |
| Approval / Rejected | Rejected | Admin/Status/Danger Subtle (#FEE2E2) | Admin/Status/Danger Text (#B91C1C) | none | 87×22 |
| Approval / Returned | Returned | Admin/Surface/Default (#FFFFFF) | Admin/Status/Warning Text (#B45309) | none | 87×22 |
| Attendance / Absent | Absent | Admin/Status/Danger Subtle (#FEE2E2) | Admin/Status/Danger Text (#B91C1C) | none | 74×22 |
| Attendance / Finished | Finished | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | none | 87×22 |
| Attendance / Missing clock-out | Missing clock-out | Admin/Surface/Default (#FFFFFF) | Admin/Status/Warning Text (#B45309) | none | 147×22 |
| Attendance / Not started | Not started | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | Admin/Text/Secondary (#3F4C5F) | 101×22 |
| Attendance / On break | On break | Admin/Status/Warning Subtle (#FFF1DD) | Admin/Status/Warning Text (#B45309) | Admin/Status/Warning Text (#B45309) | 81×22 |
| Attendance / On leave | On leave | Admin/Accent/Subtle (#E0F7FC) | Admin/Accent/Strong (#006C87) | Admin/Accent/Strong (#006C87) | 81×22 |
| Attendance / Pending sync | Pending sync | Admin/Surface/Default (#FFFFFF) | Admin/Text/Secondary (#3F4C5F) | none | 114×22 |
| Attendance / Working | Working | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | Admin/Status/Success Text (#166534) | 75×22 |
| Delivery / Draft | Draft | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | Admin/Text/Secondary (#3F4C5F) | 61×22 |
| Delivery / Failed | Failed | Admin/Status/Danger Subtle (#FEE2E2) | Admin/Status/Danger Text (#B91C1C) | none | 74×22 |
| Delivery / Ready | Ready | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | none | 67×22 |
| Delivery / Scheduled | Scheduled | Admin/Accent/Subtle (#E0F7FC) | Admin/Accent/Strong (#006C87) | none | 94×22 |
| Delivery / Sent | Sent | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | none | 61×22 |
| Delivery / Synced | Synced | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | none | 74×22 |
| Record / Active | Active | Admin/Status/Success Subtle (#DCFCE7) | Admin/Status/Success Text (#166534) | Admin/Status/Success Text (#166534) | 68×22 |
| Record / Archived | Archived | Admin/Surface/Default (#FFFFFF) | Admin/Text/Secondary (#3F4C5F) | Admin/Text/Secondary (#3F4C5F) | 81×22 |
| Record / Completed | Completed | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | none | 94×22 |
| Record / Inactive | Inactive | Admin/Surface/Sunken (#EDF1F6) | Admin/Text/Secondary (#3F4C5F) | Admin/Text/Secondary (#3F4C5F) | 81×22 |
| Record / Invited | Invited | Admin/Accent/Subtle (#E0F7FC) | Admin/Accent/Strong (#006C87) | none | 81×22 |
| Record / On hold | On hold | Admin/Status/Warning Subtle (#FFF1DD) | Admin/Status/Warning Text (#B45309) | none | 81×22 |
| Record / Planning | Planning | Admin/Accent/Subtle (#E0F7FC) | Admin/Accent/Strong (#006C87) | Admin/Accent/Strong (#006C87) | 81×22 |

Seen on the screens: attendance badges in Attendance and the dashboard live table; approval badges in Working Hours, Time Corrections and Leave Management; delivery badges in Announcements and Export history; record badges in Employees, Projects and Teams.
