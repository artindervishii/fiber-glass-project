# Developer handoff · 1 · Tokens and typography

Source: Lindi node `1:17883`, document revision 167. Machine-readable values: `../tokens.json`, `../text-styles.json`.

Source of truth for colour, type, spacing and size. Names match the variables and text styles in this file.

## Colour tokens · collection “fiberglass-aa” · modes Light and Dark

### Background and surface

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Background/App | #F5F7FA | #0B1120 | Screen background |
| Surface/Default | #FFFFFF | #121A2B | Cards, inputs, tab bar |
| Surface/Raised | #FFFFFF | #182236 | Sheets, dialogs |
| Surface/Sunken | #EDF1F6 | #0E1626 | Segmented track, icon tiles |
| Surface/Brand | #0B1426 | #141E33 | Hero card, toast |
| Surface/Pressed | #EDF1F6 | #1D2940 | Pressed rows, secondary button |

### Text

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Text/Primary | #0B1426 | #F1F5F9 | Titles and values |
| Text/Secondary | #475569 | #A8B3C7 | Body text, row labels |
| Text/Tertiary | #4B5B70 | #9AA7BC | Captions, helper text |
| Text/Disabled | #94A3B8 | #56637A | Disabled labels |
| Text/Accent | #007A99 | #00C2E8 | Links, text buttons |
| Text/Accent On Subtle | #006C87 | #00C2E8 | Text on Accent/Subtle |
| Text/On Brand | #FFFFFF | #F1F5F9 | Text on the hero card |
| Text/On Brand Secondary | #C7D0DE | #C7D0DE | Hero sub line |
| Text/On Brand Muted | #A8B3C7 | #A8B3C7 | Hero labels |
| Text/On Brand Idle | #7E8DA6 | #7E8DA6 | Idle numerals, not working |

### Border

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Border/Default | #D8DEE8 | #243049 | Cards, dividers |
| Border/Strong | #B6C0CE | #34425E | Inputs, secondary button |
| Border/Focus | #007A99 | #00C2E8 | Focused input, selected chip |

### Brand, accent and action

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Brand/Navy | #0B1426 | #0B1426 | Logo, label on orange |
| Brand/Fiber Cyan | #00C2E8 | #00C2E8 | Strand, live accents |
| Brand/Safety Orange | #FF8A00 | #FF8A00 | Break and warnings |
| Accent/Default | #007A99 | #00C2E8 | Selected controls |
| Accent/Subtle | #E0F7FC | #0B2C3A | Selected chip fill |
| Action/Primary | #0B1426 | #00C2E8 | Primary button |
| Action/On Primary | #FFFFFF | #0B1426 | Primary button label |
| Action/Primary Pressed | #24314B | #5AD8F0 | Primary button, pressed |
| Action/Disabled | #E2E8F0 | #1D2940 | Disabled button fill |

### Status

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Status/Success | #15803D | #22C55E | Start Work, Resume Work |
| Status/On Success | #FFFFFF | #04210F | Label on success |
| Status/Success Pressed | #166534 | #4ADE80 | Success button, pressed |
| Status/Success Text | #166534 | #4ADE80 | Approved, synced text |
| Status/Success Subtle | #DCFCE7 | #0F2A1C | Approved chip, success banner |
| Status/Warning | #FF8A00 | #FF8A00 | Start Break, break hero |
| Status/Warning Pressed | #E67A00 | #FFA033 | Warning button, pressed |
| Status/Warning Text | #B45309 | #FFB155 | Pending text and icons |
| Status/Warning Subtle | #FFF1DD | #33210A | Pending chip, warning banner |
| Status/Danger | #DC2626 | #DC2626 | Confirm stop, input error |
| Status/Danger Pressed | #B91C1C | #EF4444 | Danger button, pressed |
| Status/Danger Text | #B91C1C | #F87171 | Error text, tonal stop label |
| Status/Danger Subtle | #FEE2E2 | #2D1215 | Tonal Stop Work, error banner |
| Status/Danger Subtle Pressed | #FECACA | #45191D | Tonal stop, pressed |
| Status/Neutral Subtle | #EDF1F6 | #1D2940 | Neutral chip |
| Status/Live Dot | #4ADE80 | #4ADE80 | Dot in the Working chip |

### Navigation and overlays

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Navigation/Active Pill | #0B1426 | #0B2C3A | Active tab pill |
| Navigation/Active Icon | #00C2E8 | #00C2E8 | Active tab icon |
| Overlay/Scrim | #060B16 60% | same | Behind sheets and dialogs |
| Overlay/On Brand Divider | #FFFFFF 16% | same | Dividers on the hero card |
| Overlay/On Brand Chip | #FFFFFF 14% | same | Status chip on the hero card |

### Rules
- Never use a hex value in code. Reference the token by name.
- Status is never colour alone. Every status has an icon or a label.
- Label on Status/Warning (orange) is Brand/Navy in both modes.
- Screens in this file use these exact values as plain fills.
- They are not bound to the variables. See board 4, known limits.

## Layout tokens · “fiberglass-aa · Layout”

### Space

| Space | px |
| --- | --- |
| Space/2 | 2 |
| Space/4 | 4 |
| Space/6 | 6 |
| Space/8 | 8 |
| Space/12 | 12 |
| Space/16 | 16 |
| Space/20 | 20 |
| Space/24 | 24 |
| Space/32 | 32 |
| Space/40 | 40 |
| Space/48 | 48 |

### Radius

| Radius | px | Used by |
| --- | --- | --- |
| Radius/Chip | 8 | Status chips |
| Radius/Control | 12 | Buttons, inputs, choice chips, banners |
| Radius/Card | 16 | Cards, 72 px buttons |
| Radius/Sheet | 24 | Bottom sheet top corners, dialogs |
| Radius/Hero | 24 | Hero card |

### Size

| Size | px | Used by |
| --- | --- | --- |
| Size/Touch Minimum | 48 | Smallest tap target, gloves on |
| Size/Button | 56 | Standard button height |
| Size/Button Hero | 72 | Start Work, Start Break, Resume Work |
| Size/Input | 56 | Text and date fields |
| Size/Choice Chip | 56 | Minimum height, grows to two lines |
| Size/Status Chip | 28 | Status chips, not tappable |
| Size/Icon | 24 | Default icon, 20 and 16 inside chips |
| Size/Header | 56 | Title header, 64 on Home |
| Size/Tab Bar | 54 | Plus the bottom safe-area inset |
| Size/Screen Margin | 20 | Left and right content padding |

### Elevation

| Elevation | Value |
| --- | --- |
| Cards | None. 1 px Border/Default only. |
| Segmented, selected | 0 1 3 rgba(11,20,38,0.14) |
| Toast | 0 8 24 rgba(6,11,22,0.28) |

## Text styles · prefix “FG/” · Manrope for numerals and headings, Inter for interface text

| Style | Font | Weight | Size / line | Tracking | Use | Sample |
| --- | --- | --- | --- | --- | --- | --- |
| FG/Display/Hero | Manrope | 800 | 72 / 76 | -2 | Day total on the hero card | 8:27 |
| FG/Display/Timer | Manrope | 800 | 60 / 68 | -1.5 | Running timer, hh:mm:ss | 04:02:18 |
| FG/Display/Numeral | Manrope | 800 | 36 / 40 | -0.5 | Totals on cards | 25:19 |
| FG/Display/Stat | Manrope | 800 | 22 / 28 | 0 | Start, end and break values | 07:12 |
| FG/Heading/H1 | Manrope | 800 | 28 / 34 | -0.3 | Result titles | Work completed |
| FG/Heading/H2 | Manrope | 700 | 22 / 28 | -0.2 | Greeting, sheet titles | Good morning, Arben |
| FG/Heading/Screen | Manrope | 700 | 19 / 26 | 0 | Title in the header | Leave request |
| FG/Heading/Title | Inter | 600 | 18 / 24 | 0 | Group titles | Notifications |
| FG/Body/Large | Inter | 400 | 17 / 24 | 0 | Long text, news article | Winter safety briefing |
| FG/Body/Input | Inter | 500 | 16 / 22 | 0 | Text inside inputs | FG-2041 |
| FG/Body/Default | Inter | 400 | 15 / 22 | 0 | Body text | Check your day before you confirm. |
| FG/Body/Strong | Inter | 600 | 15 / 22 | 0 | Row titles and values | FTTH Leipzig-Gohlis · Lot 3 |
| FG/Body/Small | Inter | 500 | 14 / 20 | 0 | Banners, hero sub line | Started 07:12 · Break 0:30 h |
| FG/Label/Button Hero | Inter | 700 | 20 / 24 | 0 | Label on 72 px buttons | Start Work |
| FG/Label/Button | Inter | 700 | 17 / 24 | 0 | Label on 56 px buttons | Submit Request |
| FG/Label/Field | Inter | 600 | 14 / 20 | 0 | Label above an input | Employee ID |
| FG/Label/Section | Inter | 600 | 13 / 18 | 0 | Section labels, chips | Upcoming |
| FG/Label/Caption | Inter | 500 | 13 / 18 | 0 | Captions, helper and error text | Request no. L-2026-0431 |
| FG/Label/Tab | Inter | 600 | 12 / 16 | 0 | Tab bar labels, 700 when active | Hours |

### Rules
- Numerals use tabular figures so the running timer does not shift.
- Honour the system text size up to 130 %. Display styles stop at 115 %.
- Sentence case everywhere. No all-caps labels.
- Text on screens is not linked to these styles yet, except section labels. Values match.
