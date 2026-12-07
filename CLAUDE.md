# fiberglass-aa — shared rules for every session

Workforce system for a fibre-optic construction company: an Expo employee app (`mobile/`), a Next.js admin dashboard (`web-admin/`, phase 2), and one Spring Boot modular monolith (`backend/`) with one PostgreSQL database serving both. Requirements: `.claude/requirements.md` (phase 1) and the phase-2 brief in your session. Do **not** create `website/` yet (the user decided on 2026-12-04 that it waits), a second backend or database, temporary admin pages, extra Markdown docs or reports.

## Working in this repo
- Each session works in its own git worktree and branch, and commits only to that branch. Do not push. Only the orchestrator merges into `main`.
- Commit messages never mention Claude or other AI tools: no `Co-Authored-By` or "Generated with" lines (user decision 2026-12-04).
- Stay inside the files your brief says you own. Need a change elsewhere (a shared file, a dependency, the API contract, a migration outside your range)? Stop and ask the orchestrator; don't make it yourself.
- Ask the user nothing directly: questions go to the orchestrator.
- Before reporting done, the build and your tests must pass. Where your work has a UI, you must have checked the rendered result (emulator or browser) in light and dark mode and in German for long labels.
- No TODO comments, no swallowed exceptions, no `any` without a reason, no fake data outside dev-only mocks.

## Design (the foundation for the UI)
- Phase 3 (user decision 2026-12-04): the drawings are the foundation, not a limit. Where "Visual direction" below differs from them, it wins. Improve layouts and components beyond the drawings where that clearly helps, without changing behaviour or business rules. Phase 3 uses no Lindi or other design tools: changes go straight into the code.
- `design/` is a read-only export of the Lindi file (doc `cmx0m3d9100c8rerm6puy7xqz`). Only the design-export session uses the Lindi MCP; everyone else reads `design/`.
- `design/tokens.json`: colours (light and dark), spacing, radius, sizes, elevation. `design/text-styles.json`: the `FG/` text styles. `design/screens/<area>/<slug>.png` + `.json` outline, indexed in `design/screens/index.json`. `design/handoff/` has the developer handoff boards as text (component specs, states, behaviour). `design/assets/` has SVG artwork.
- Screen PNGs were rendered with fallback fonts: take typography from `FG/` styles, not from the pixels.
- Screens are drawings: build them from tokens and shared components, never from screenshots or images of the design.
- Dark mode is drawn for 11 screens and DE/SQ for 6 each. Every other screen still supports both themes and all three languages using the same tokens.
- The admin dashboard's design is exported to `design/web-admin/` (same layout: `tokens.json`, `text-styles.json`, `screens/<section>/…` + `index.json`, `components/`, `handoff/`, `flows.json`, `assets/`). It is the foundation for `web-admin/`; the mobile export is the foundation for `mobile/`.

## Visual direction (phase 3; wins over the drawings)
The app and the dashboard share one brand, each at its own density. The app is simple and large, for gloves and sunlight. The dashboard is compact, for working with data all day.
- **Colour.**
  - Neutral backgrounds and surfaces do most of the work.
  - Brand navy (the ink colour) is the primary action and the selected state. In dark mode the primary is inverted, the same way in both apps: an off-white fill with navy text. Cyan marks only focus, small selection details and the logo, never large fills.
  - Semantic colours: green for success, amber for attention, red for destructive actions and errors, grey for neutral.
  - Status is a small dot or icon plus a text label, never colour alone.
  - One accent colour per view.
  - Dark mode uses blue-grey surfaces in three tonal levels, never pure black or white. Text contrast is at least 4.5:1 (3:1 for large text and icons).
- **Type.** Manrope for page and section titles, Inter for everything else.
  - Weights: 600 for titles, 500 for labels and emphasis, 400 for body text. 700 only for the few numbers that matter.
  - Use the theme's text roles, never raw sizes.
  - Tabular numerals for timers, durations, totals, balances and table dates.
- **Shape and depth.**
  - Radius 6 px for web controls and small elements, 8 px for mobile buttons, inputs and menus, 12 px for cards, sheets and dialogs. Full rounding only for avatars, dots and switches. No pill-shaped buttons.
  - Cards separate with a 1 px border or a tonal surface, with no shadow and no card inside a card. Shadows only on floating layers: menus, popovers, sheets, dialogs and toasts.
- **Decoration.**
  - Keep the logo. No decorative artwork, glows or gradients on data surfaces.
  - Icons only where they help recognition, at text size, without tinted circles or squares.
  - Empty, error and no-permission states: a small icon, one sentence and one action, with no illustration.
- **Buttons.** Primary, secondary (tonal), outline, ghost, destructive and icon-only, with one primary per screen or dialog.
  - Mobile: 48 px high, 56 px for Start, Stop, Break and Resume. Full width only for a screen's main action.
  - Web: 32 px high, 36 px at page level, and only as wide as the label needs.
  - Loading never changes the size. Disabled stays readable.
  - Destructive is red text or outline, and solid red only in the confirming step.
  - Every interactive element on the web has a visible focus ring.
- **Spacing.** The theme's 4 px scale.
  - Mobile: 20 px screen padding.
  - Dashboard: 24 px page padding, 40 px table rows (36 px compact), 16 px between form fields, 32 px between sections.
- **Motion.** 150–200 ms, for state changes, sheets and toasts only. Respect reduced motion.
- **Reach.**
  - Touch targets on mobile are at least 48 px.
  - The dashboard works well from 1024 px and stays usable down to 390 px.

## Business defaults (approved by the user; keep them configurable, never hardcoded)
- Labour rules: German ArbZG. 30 min break after 6 h, 45 min after 9 h, 10 h daily maximum. Overtime chip after the employee's daily target. Warning at 9:30, "Still working?" check at 10:00. Breaks under 1 minute are discarded.
- Default company time zone `Europe/Berlin`; default holiday region Germany/Saxony (`DE-SN`). Each employee has a time zone.
- Contracted hours come from the employee's work schedule (default 40 h, Mon–Fri 8 h). Never assume 8 h/40 h in code.
- Leave: default 26 days/year, carry-over expires 31 March, full days only. Sick leave expects a certificate (photo or PDF, ≤10 MB) that can be added later; required from day 1 (configurable).
- A session that crosses midnight counts toward the day it started.
- After an admin resets a password the employee must change it at next login.
- Lock screen: Android ongoing notification with actions now; iOS Live Activity later.

## Backend conventions (`backend/`)
- Java 25 (Gradle toolchain), Spring Boot 4.2.x, Gradle Kotlin DSL, PostgreSQL 18, Flyway, springdoc-openapi. No Lombok, no MapStruct, no Redis/Kafka/S3.
- Root package `com.fiberglassaa`. One package per module: `common`, `auth`, `identity`, `organization`, `scheduling`, `attendance`, `timesheet`, `corrections`, `leave`, `documents`, `notifications`, `audit` (later also `dashboard`, `reports`, `search`, `weekreview`, and in phase 4 `qualifications`, `briefings`, `sitereports`).
- Inside a module: `XController` → `XService` → `XRepository`/entities; request/response DTOs are Java records in `api/`; a small hand-written mapper. Entities never leave the module through REST.
- Modules use each other's **services**, never each other's repositories or tables. Cross-module references are by UUID.
- Cross-module side effects (e.g. "notify the employee") go through Spring application events in `common.events`, handled with `@TransactionalEventListener`.
- Business calculations live in plain, unit-tested classes (e.g. `TimesheetCalculator`, `LeaveDayCalculator`).
- Every protected operation checks permission **and** scope (self / own teams / all) in the service layer using `common.security` helpers. Never trust the client for the employee ID: self-service endpoints take it from the token.
- Errors: throw `ApiException(ErrorCode, ...)`; the global handler returns RFC 9457 `application/problem+json` with `code`, `reference` and `fieldErrors`. Never return stack traces or exception messages.
- Logging: structured, with the request ID. Never log passwords, tokens, document content, GPS coordinates or other personal data beyond IDs.

## Database
- UUID primary keys, `timestamptz` for instants (stored UTC), `date` for calendar days, `version bigint` on editable rows, FK + unique + check constraints, indexes on FKs and time ranges.
- Migration version ranges (avoid clashes between parallel branches): backend-core `V1`–`V199`, attendance/timesheet/corrections `V300`–`V399`, leave/documents/notifications `V400`–`V499`, admin-dashboard backend extensions `V500`–`V599`, orchestrator `V900`+. `spring.flyway.out-of-order=true` in the `dev` profile only.
- Never edit a migration that is already on `main`; add a new one.

## API contract
- Base path `/api/v1`. Employee self-service under `/me/...`; management under resource paths (`/employees`, `/leave-requests`, `/time-corrections`, …) for the future dashboard.
- JSON: instants ISO-8601 UTC (`2026-11-29T07:12:00Z`), dates `YYYY-MM-DD`, durations as integer **minutes**, IDs UUID, enums UPPER_SNAKE (language codes are lowercase `en|de|sq`). Optional fields are absent, not `null`. Lists: `page`, `size`, `sort`; response `{ items, page, size, totalItems, totalPages }`.
- Errors (problem+json): `{ type, title, status, code, detail, reference, fieldErrors: [{ field, code }] }`. The mobile app maps `code` to localized text; never show `detail` to users.
- Error codes (extend only through the orchestrator): `VALIDATION_FAILED`, `AUTH_INVALID_CREDENTIALS`, `AUTH_ACCOUNT_LOCKED`, `AUTH_ACCOUNT_DISABLED`, `AUTH_TOKEN_EXPIRED`, `AUTH_TOKEN_INVALID`, `AUTH_REFRESH_INVALID`, `AUTH_PASSWORD_CHANGE_REQUIRED`, `AUTH_MFA_REQUIRED`, `AUTH_MFA_INVALID`, `AUTH_MFA_SETUP_REQUIRED`, `AUTH_RESET_TOKEN_INVALID`, `AUTH_TEMPORARY_PASSWORD_EXPIRED` (403, so clients don't treat it as "signed out"), `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `ATTENDANCE_INVALID_TRANSITION`, `ATTENDANCE_SESSION_ALREADY_OPEN`, `ATTENDANCE_NOT_ASSIGNED_TO_JOB_SITE`, `CORRECTION_INVALID`, `CORRECTION_NOT_PENDING`, `LEAVE_INSUFFICIENT_BALANCE`, `LEAVE_OVERLAP`, `LEAVE_INVALID_RANGE`, `LEAVE_NOT_CANCELLABLE`, `DOCUMENT_TOO_LARGE`, `DOCUMENT_TYPE_NOT_ALLOWED`, `RATE_LIMITED`, `INTERNAL_ERROR`.
- The source of truth is springdoc's output, exported to `mobile/src/api/openapi.json`; TypeScript types are generated from it into `mobile/src/api/schema.d.ts` (`npm run api:types`). Only the orchestrator changes the contract after gate G1: a brief names the additions a session may make. Backend sessions don't commit `openapi.json`; the orchestrator re-exports it (`./gradlew exportOpenApi`) and regenerates `schema.d.ts` after each merge.

### Auth contract (fixed now so mobile can start)
- `POST /api/v1/auth/login` `{ login, password, deviceId, deviceName }` → `200 { accessToken, accessTokenExpiresAt, refreshToken, refreshTokenExpiresAt, mustChangePassword, user: { id, employeeId, displayName, language } }`. `login` is employee number or email.
- `POST /api/v1/auth/refresh` `{ refreshToken, deviceId }` → same shape. Rotation: the old refresh token dies; reusing a dead one revokes that device's token family (`AUTH_REFRESH_INVALID`).
- `POST /api/v1/auth/logout` `{ refreshToken }` → 204. `POST /api/v1/auth/password` (authenticated) `{ currentPassword, newPassword }` → 204.
- Access token: JWT HS256, 15 min, `sub` = user ID, claims `emp` (employee ID), `roles`. Refresh token: opaque, 30 days, stored hashed. Header `Authorization: Bearer …`. Expired access → 401 `AUTH_TOKEN_EXPIRED`.

### Self-service endpoints (DTO details live in the OpenAPI file)
- `GET /me` profile (name, employee number, email, job title, team, supervisor, contracted weekly minutes, company, time zone). `PUT /me/preferences` `{ language, notificationPreferences }`.
- `GET /me/job-sites` assigned job sites.
- `GET /me/attendance/status` server snapshot: `state` (`NOT_WORKING`, `WORKING`, `ON_BREAK`), open session (start, job site, breaks), today's worked/break minutes, flags (`BREAK_DUE`, `OVERTIME`, `NEAR_LIMIT`, `LIMIT_CHECK`), open issues (`MISSING_CLOCK_OUT` with date), `serverTime`.
- `POST /me/attendance/events/sync` batch upload, see Offline sync.
- `GET /me/timesheets/week?date=` · `GET /me/timesheets/month?month=YYYY-MM` · `GET /me/timesheets/days/{date}` (sessions, breaks, start/stop locations, flags, pending corrections, suggested end time).
- `GET|POST /me/time-corrections`, `GET /me/time-corrections/{id}`, `POST /me/time-corrections/{id}/cancel`.
- `GET /me/leave/balance?year=` · `POST /me/leave-requests/preview` (working days, excluded dates, balance after, shortfall, overlaps) · `GET|POST /me/leave-requests` · `GET /me/leave-requests/{id}` · `POST /me/leave-requests/{id}/cancel` · `POST /me/leave-requests/{id}/documents`.
- `POST /me/documents` (multipart; JPEG/PNG/HEIC/PDF ≤10 MB) · `GET /documents/{id}/content` (owner or explicitly permitted HR; every access audited).
- `GET /me/notifications` · `GET /me/notifications/unread-count` · `GET /me/notifications/{id}` · `POST /me/notifications/{id}/read` · `POST /me/notifications/read-all` · `PUT /me/devices/{deviceId}` `{ platform, pushToken, appVersion }` · `DELETE /me/devices/{deviceId}`.

## Offline sync contract
- The app writes every attendance action to a SQLite outbox **before** anything else. Event: `{ clientEventId (UUID v4), type, occurredAt (UTC instant), timeZone, jobSiteId?, location: { status: CAPTURED|UNAVAILABLE|PERMISSION_DENIED, latitude?, longitude?, accuracyMeters?, address? }, voidsClientEventId? }`. Types: `WORK_START`, `BREAK_START`, `BREAK_END`, `WORK_STOP`, `VOID` (the 3-second undo of a start), `LIMIT_CONFIRMED` (the "I'm still working" answer at the daily limit).
- Outbox rows carry the local user's ID; they are only ever read or sent while that same user is signed in.
- Local statuses: `SAVED` → `SENDING` → `SYNCED` | `FAILED` (after 3 attempts, user can retry) | `REJECTED` / `NEEDS_REVIEW` (server verdict, shown to the user).
- `POST /me/attendance/events/sync` `{ deviceId, sentAt, events: [...] }`, events sorted by `occurredAt` → `200 { results: [{ clientEventId, status: ACCEPTED|DUPLICATE|REJECTED|NEEDS_REVIEW, code?, eventId }], status: <attendance status snapshot> }`. Per-event outcomes; the batch itself only fails on auth/validation.
- Server: unique `(employee_id, client_event_id)` makes replays return the original result. A per-employee row lock serialises concurrent requests. Each event keeps `occurred_at`, `received_at`, `client_sent_at` and clock skew; large skew is flagged. Late or out-of-order events trigger recomputation of the affected day. Invalid events are stored with a reason and status, never dropped.
- Hours are always computed from `occurred_at`, never from when the event arrived.
- Location is captured only at `WORK_START` and `WORK_STOP`. No continuous tracking.

## Design decisions (orchestrator, after the design export)
Where the drawings and the rules disagree, this is what we build. Policy values live in company settings, never in code.
- **Location.** Company policy `locationRequiredToStart` (default true, as drawn): with permission off, Start shows the permission sheet and does not start. No GPS fix at start: "Try again" or "Start and flag for review" (event with `UNAVAILABLE`, server marks it `NEEDS_REVIEW`). Stop is never blocked: without a location it is saved and flagged. `NEEDS_REVIEW` events count toward hours until a supervisor resolves them; `REJECTED` events don't.
- **Daily limit.** At the limit the app shows "Still working?". "Stop work now" sends `WORK_STOP`. "I stopped earlier" sends `WORK_STOP` now and opens the correction form for that day with reason `FORGOT_TO_STOP`. "I'm still working" sends `LIMIT_CONFIRMED`. With no confirmation, the server ends the session at midnight of its start day (employee time zone) with a system stop flagged for review; the day shows as incomplete and a missing clock-out appears next morning. A later real `WORK_STOP` before midnight replaces the system stop, and a late `LIMIT_CONFIRMED` reopens the session. Policy `autoStopUnconfirmedAtMidnight` (default true).
- **Overtime** is recorded and shown (chip past the daily target, totals in hours). No approval step (the user decided this on 2026-11-30); the drawn "goes to … for approval" line is not shown.
- **Overtime totals count per week by default** (user decision 2026-11-30, as drawn): work beyond the weekly target from the schedule, policy `overtimeRule = AFTER_WEEKLY_TARGET` (admins may switch to `AFTER_DAILY_TARGET`). The live Home chip still appears after the day's target.
- **Push text stays generic** (e.g. "Your leave request was updated"), even where the lock-screen drawing shows names and dates. Details appear only inside the app.
- **Login attempts.** `AUTH_INVALID_CREDENTIALS` may carry an optional `remainingAttempts` (shown as "3 attempts left" when 3 or fewer remain). Failures are counted per normalised login whether or not the account exists, so responses don't reveal which accounts exist.
- **Sick certificate deadline.** `certificateDueOn` = the Nth working day after the sick leave ends (policy `sickCertificateDueWorkingDays`, default 1). It is shown in the app; nothing changes automatically when it passes.
- **Notification Undo.** `POST /me/notifications/{id}/unread` → 204 undoes "mark as read".
- **Notification question at first sign-in** (user decision 2026-12-07). Right after a user's first sign-in on a device, the app explains once what notifications bring and, on "Turn on", shows the system dialog. "Not now" is respected: the question isn't repeated, and the soft prompts after sending a request remain the way back.
- **Tab transitions** (user decision 2026-12-07). Tabs fade with a small shift in 200 ms instead of switching instantly, and the tab indicator slides along; screens opened on top slide in 250 ms. With reduce motion they only dissolve.
- **Announcements in the app** (user decision 2026-12-04). The mobile design draws none of these, so they are built from existing components and tokens:
  - the priority chip;
  - Important announcements pinned for 24 h;
  - unread Urgent announcements on Home;
  - the "Confirm" button when the office asks for a read confirmation.

  Priority: Normal is listed only, Important pushes silently, Urgent pushes with sound.
- **Sync error reference.** Error screens show the problem `reference` when there is one; the drawn `SYNC-503` is only an example.
- **Typography and colours.** Since phase 3, each app's `src/theme` is the token source; the `tokens` generator scripts no longer regenerate it from `design/*.json`. "Visual direction" decides where the drawings and the theme disagree.

## Mobile conventions (`mobile/`)
- Expo SDK 58, React Native 0.88, TypeScript strict, Expo Router, development builds (not Expo Go).
- Server state: TanStack Query. Global client state: Zustand, only for session and preferences. Forms: react-hook-form + zod. Storage: expo-secure-store (refresh token), expo-sqlite (outbox and cached attendance). i18n: i18next + expo-localization. Icons: lucide-react-native. Fonts: Manrope + Inter via `@expo-google-fonts`.
- Layout: `app/` holds thin route files only; `src/theme` (the token source, typography, ThemeProvider); `src/components` (shared components from the handoff map); `src/features/<feature>` (screens, hooks, API calls, feature-local components); `src/offline` (SQLite, outbox, sync engine); `src/api` (client, generated types, error mapping); `src/i18n/locales/{en,de,sq}/<namespace>.json`.
- Never put hex colours, raw font sizes or magic spacing in components: use theme tokens and `FG/` text styles.
- Every visible string goes through i18next. Each feature owns its namespace file in all three languages; keys must match across `en`, `de`, `sq`.
- Screens render; hooks hold logic. Timers are derived from saved timestamps, never from a counter.
- API base URL: `EXPO_PUBLIC_API_URL` if set; otherwise derived from the Expo dev server host, port 8080 (`10.0.2.2` on the Android emulator). Never hardcode an IP.
- Dev-only mocks: allowed only behind `EXPO_PUBLIC_API_MOCKS=1`, in `src/features/<feature>/mocks.ts`. They are deleted before release.

## Admin dashboard conventions (`web-admin/`, phase 2)
- Next.js (App Router, latest stable), React, TypeScript strict, Tailwind CSS, TanStack Query, TanStack Table, react-hook-form + zod, Recharts, next-intl (EN/DE/SQ, keys matching across languages), Radix/shadcn primitives restyled to the design. Vitest + Testing Library; Playwright for browser tests. No monorepo tooling: `web-admin/` builds and deploys on its own.
- Theme tokens live in `src/theme` and feed Tailwind; no hex colours, raw sizes or magic spacing in components. Light and dark mode both follow "Visual direction".
- Auth: the Next.js server is a thin pass-through (BFF). It logs in with `clientType: WEB`, keeps access and refresh tokens in HttpOnly, Secure, SameSite=Strict cookies (never readable by browser JavaScript), refreshes them, and forwards API calls to the backend. No business logic or hour/leave calculations in the web app: it shows what the backend returns. UI uses `GET /me/access` only to show/hide; the backend enforces every permission.
- Protect state-changing BFF routes against CSRF (SameSite cookies plus Origin check); set security headers. Never log tokens or personal data.
- API types are generated from `mobile/src/api/openapi.json` into `web-admin/src/api/schema.d.ts`; the orchestrator re-exports the contract after backend merges.
- Layout: `src/app/` thin routes, `src/components/` shared UI, `src/features/<feature>/` screens/hooks/API calls, `src/lib/` (BFF, auth, API client), `src/i18n/` messages per namespace.

## Phase 2 decisions (approved by the user 2026-12-03)
- **Two-step sign-in** for the dashboard: TOTP codes from an authenticator app (no external service), required for accounts with admin or HR permissions, configurable. Mobile sign-in is unchanged.
- **Email** (employee invitations, forgot password / reset link) goes through SMTP configured by env vars. In development it goes to the local Mailpit inbox from `docker-compose.yml`; production needs the user's SMTP details later, and nothing is sent until they are configured.
- **Attendance map**: OpenStreetMap tiles in development; production uses a map provider key the user supplies later (env var). No continuous tracking: only the recorded start/stop locations.
- **Weekly hours review**: supervisors approve an employee's week or request clarification, as drawn. A later approved correction or late event reopens that week; nothing is hard-locked. Mobile is unchanged.
- **Reports**: preview, CSV/XLSX/PDF, and an export history; generated files are kept 30 days in server storage outside any web root, served only through authorised endpoints.

### Where the admin design disagrees with these rules (orchestrator, 2026-12-03)
The dashboard shows what the backend computes; sample figures and texts on the screens are not rules.
- **Forgotten clock-out**: the backend rule stays (auto-stop at midnight of the start day unless confirmed, `autoStopUnconfirmedAtMidnight`). Screens that say "stopped at the 10:00 check" show the backend's actual stop time instead.
- **Overtime** follows `overtimeRule` (weekly by default, per the user's decision). Labels such as "Above contracted daily hours" change with the rule.
- **Invitations**: by email when the employee has an email address; otherwise the admin gets a one-time set-password link/code to hand over (shown once). SMS invitations are not built until the user provides an SMS provider.
- **Announcement pushes** carry a generic line plus the announcement's title, never its body; the compose screen says the title appears on lock screens. Other push text stays generic.
- **Role scopes**: the design's "Team / All / Whole company" labels map onto the backend's self / team / all scopes; no new scope model.
- **Leave**: full days only and the configured entitlement apply, whatever sample rows show (e.g. "28 days", "half-day").
- **Colours and spacing**: `design/web-admin/tokens.json` wins over boards and stray drawn values (e.g. dark Danger).
- **Settings > Notifications and Settings > Mobile app** have no screens: leave them out of the navigation.
- **Settings pages** (orchestrator, 2026-12-03). Build every drawn setting that configures something the system already does; defaults stay the current values, not the drawn samples.
  - Company: name, commercial register, contact email and phone, address, logo (PNG/JPEG only, no SVG; used on PDF exports and in the dashboard), default language, time zone.
  - Working time: schedules, break rules, overtime rule, overtime notice and daily limit.
  - Leave: entitlement, carry-over expiry, sick-certificate rules, holiday region and holidays.
  - Location: `locationRequiredToStart`, `autoStopUnconfirmedAtMidnight`, and the fixed "start and stop only" notice.
  - Security: two-step requirement, own two-step, minimum password length, failed-attempt lockout, dashboard inactivity sign-out, active sessions with sign-out (no location).
  - Roles and permissions.
- **Settings not built**: these are new rules or conflict with decisions; list them for the user and build none without their go-ahead.
  - lock approved weeks (nothing is hard-locked)
  - automatic deduction of missing breaks
  - correction request window and "reason required" toggle (reasons are always required)
  - timesheet approval selector (weekly, by the supervisor)
  - configurable leave types and multi-step leave approval
  - carry-over cap
  - staffing warning
  - GPS wait and last-known position (app constants)
  - job-site distance check
  - offline toggles and sync flags
  - email notification preferences
  - data-retention settings
  - date/number format and first day of week (formats follow the language; weeks start Monday)
  - available languages (always EN/DE/SQ)

## Phase 4 features (user delegated the choices to the orchestrator, 2026-12-05)
The user asked for the features this kind of company needs, with the recommended options and no questions. The orchestrator chose three; the API is fixed in the orchestrator's phase-4 contract (named in each brief).
- **Qualifications and certificates** with expiry: types with their own reminder lead time, a matrix of employees × types, reminders to the employee and an alert to HR. Read-only in the app.
- **Safety briefings** (yearly instruction, § 12 ArbSchG / DGUV Vorschrift 1): content, a named contact person, up to 5 comprehension questions, a confirmation per employee in the app, reminders, optional automatic yearly repeat, and a proof export (PDF/CSV).
- **Daily site reports** (Bautagesbericht), one per job site and day, written by supervisors in the app: weather, work done, quantities, obstructions, incidents, photos. The crew and hours come from attendance, read-only. Readable, reopenable and exportable as PDF in the dashboard.
- Defaults: permissions as in the contract (editable in Settings › Roles); no production qualification catalogue (the dev seed has examples); the app strips photo location metadata before upload; the server scales JPEG/PNG photos to ≤ 2048 px and re-encodes them without metadata.
- Not built: crew clock-in by a foreman, geofencing, payroll/DATEV export, expenses and per-diem, equipment tracking, shift planning. These need the user's rules or conflict with "no continuous tracking".
- Migrations: phase-4 backend uses `V525`–`V599`.

## Security rules (non-negotiable)
- No secrets in the repo: use env vars (see `.env.example`). Dev seed accounts exist only in the `dev` profile.
- Medical documents are stored outside any web root, served only through the authorised endpoint, and never put in push notification text.
- Push notification text is generic ("Your leave request was updated"), never medical or personal details.
- Unsynced attendance events of one user must never be visible to or sent by another user on the same device.

## Testing
- Backend: unit tests for calculators and services, MockMvc for controllers including 401/403 and cross-employee isolation, Testcontainers PostgreSQL for concurrency, idempotency and DB constraints. Run with `./gradlew test` (Docker must be running).
- Mobile: jest-expo + React Native Testing Library for logic, hooks and key components; `npm test`, `npm run typecheck`, `npm run lint`.
- Write meaningful tests, not tests that only raise the count.
