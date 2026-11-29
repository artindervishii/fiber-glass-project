# Developer handoff · 3 · Layout, screen sizes, languages, icons

Source: Lindi node `1:19382`, document revision 167.

How a screen is built, what flexes on other phones, how text grows in German and Albanian, and the icon set.

## Screen anatomy · reference frame 390 × 844

The board draws three annotated phone frames.

| Frame | Region (top to bottom) | Note on the drawing |
| --- | --- | --- |
| Tab screen | Top safe-area inset | 50 in the designs |
| Tab screen | Header · 56 | 64 on Home |
| Tab screen | Content · scrolls | 20 side margin · 16 gap · spacer, then pinned buttons |
| Tab screen | Tab bar · 54 | |
| Tab screen | Bottom inset | 34 in the designs |
| Form or detail screen | Top safe-area inset | |
| Form or detail screen | Header · 56 | back button 48 × 48 |
| Form or detail screen | Content · scrolls | fields, cards |
| Form or detail screen | Primary button · 56 | |
| Form or detail screen | Bottom inset | |
| Bottom sheet | Scrim | Overlay/Scrim, 60 % |
| Bottom sheet | Bottom sheet | radius 24 · padding 20 · grabber 40 × 4, 10 from top · buttons stacked, 12 gap |
| Bottom sheet | Bottom inset | |

- **Safe areas.** Read the insets from the device. The 50 px status bar and 34 px home indicator are placeholders.
- **Fixed.** Header and tab bar never scroll. A sheet keeps its buttons above the bottom inset.
- **Flexible.** Content scrolls when it does not fit. A spacer above the buttons absorbs spare height.
- **No tab bar.** The last button sits above the bottom inset, with 16 px of space on small insets.
- **Keyboard.** Scroll so the focused field stays 16 px above the keyboard.
- **Tap targets.** 48 × 48 at least. Hero actions are 72 high. Adjacent targets are 8 px apart or more.
- **Orientation.** Portrait only.

## Screen sizes · nothing scales, only space flexes

| Size | Example | What changes |
| --- | --- | --- |
| 360 × 640 | Small Android | Week card collapses to one line while working. Lists and forms scroll. |
| 390 × 844 | Reference | As designed. |
| 430 × 932 | Large phone | Blocks get wider, margins stay 20. Spare height goes to the spacer. |
| Above 480 | Foldable, tablet | Not designed. Cap the content column at 480 and centre it. |

- Every block is as wide as the screen minus 40. Two-up rows split the width evenly with an 8 px gap.
- Type, icons, buttons and inputs keep their size on every phone.
- Proof screens: section 14 at 360 × 640 and section 16 at 430 × 932.

## Languages · English, German, Albanian

| English | German | Albanian | Container rule |
| --- | --- | --- | --- |
| Home · Hours · Leave | Start · Stunden · Urlaub | Kreu · Orët · Lejet | Tab label, 9 characters at most |
| Start Work | Arbeit beginnen | Fillo punën | Button, one line |
| Start Break | Pause starten | Fillo pushimin | Button, one line |
| Confirm Stop Work | Arbeitsende bestätigen | Konfirmo përfundimin | Button, one line. Longest label, 22 characters |
| Keep working | Weiterarbeiten | Vazhdo punën | Button, one line |
| Unpaid leave | Unbezahlter Urlaub | Leje pa pagesë | Choice chip, wraps to two lines |
| Sick leave | Krankmeldung | Leje mjekësore | Choice chip |
| Missing clock-out | Arbeitsende fehlt | Mungon dalja | Status chip, one line, grows with text |
| Location saved at start | Standort beim Start gespeichert | Vendndodhja u ruajt në fillim | Caption, one line, then ellipsis |
| 8:27 h · of 40:00 h | 8:27 Std. · von 40:00 Std. | 8:27 orë · nga 40:00 orë | Unit comes from the string file |
| Fri, 27 Nov · 07:12 | Fr., 27. Nov. · 07:12 | Pre, 27 nën · 07:12 | Locale date, 24-hour time |
| KW 48 · 23 – 29 Nov | KW 48 · 23. – 29. Nov. | Java 48 · 23 – 29 nën | ISO 8601 week number |

- All text comes from string files: en, de, sq. No text inside images.
- Containers grow with the text. German runs about 30 % longer than English, Albanian about 20 %.
- Body text, banners and sheet copy wrap freely. Buttons and tab labels never wrap.
- Durations are h:mm. Times are 24-hour. Decimal and date formats follow the language.
- Proof screens: section 13 German, section 15 Albanian.
- Albanian strings are a first translation. Have a native speaker review them before release.

## Icons · 24 px grid, 2 px stroke, round caps and joins

| | | | | | |
| --- | --- | --- | --- | --- | --- |
| home | clock | calendar | user | bell | arrow-left |
| chevron-right | map-pin | play · filled | stop · filled | coffee | pause |
| check | circle-check | circle-x | triangle-alert | circle-alert | camera |
| upload | file | image | lock | phone | refresh |
| cloud-off | smartphone | crosshair | plus | megaphone | pencil |
| log-out | globe | | | | |

- One line style for the whole set. Only play and stop are filled, so the two main actions read at a glance.
- Sizes: 24 by default, 20 in compact buttons and fields, 16 inside chips. Stroke stays 2 px at every size.
- An icon takes the colour of the text beside it. It is never the only carrier of meaning.
- The tap target is the 48 px parent, never the icon itself.
- Names follow the closest Lucide icon, so the set can be swapped for a library with the same style.
