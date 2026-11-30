-- Attendance: events from the devices are the source of truth. Sessions and breaks are a projection
-- rebuilt from the events (in occurred_at order) whenever late, out-of-order or corrected events
-- change a day. Instants are timestamptz (UTC), work days are dates in the employee's time zone.

-- One row per employee; sync batches, corrections and scheduled jobs lock it (select ... for update)
-- so changes to one employee's attendance are serialised.
create table attendance_employee_locks (
    employee_id uuid primary key references employees (id) on delete cascade,
    created_at  timestamptz not null default now()
);

-- Every attendance event, valid or not. Device events are never deleted or edited in what the device
-- sent: corrections and supervisor decisions set corrected_occurred_at / resolution_* instead.
-- SYSTEM events are stops the server adds at midnight; CORRECTION events come from approved corrections.
create table attendance_events (
    id                         uuid primary key default uuidv7(),
    employee_id                uuid         not null references employees (id),
    client_event_id            uuid         not null,
    source                     varchar(20)  not null,
    type                       varchar(20)  not null,
    occurred_at                timestamptz  not null,
    corrected_occurred_at      timestamptz,
    -- coalesce(corrected_occurred_at, occurred_at): the time the projection uses.
    effective_at               timestamptz  not null,
    received_at                timestamptz  not null,
    client_sent_at             timestamptz,
    -- Device clock minus server clock when the batch arrived.
    clock_skew_seconds         bigint,
    large_clock_skew           boolean      not null default false,
    time_zone                  varchar(64)  not null,
    device_id                  varchar(100) not null,
    job_site_id                uuid,
    location_status            varchar(20),
    latitude                   double precision,
    longitude                  double precision,
    accuracy_meters            double precision,
    address                    varchar(255),
    voids_client_event_id      uuid,
    -- Verdict that does not depend on other events: ACCEPT, REVIEW (flagged) or REJECT (invalid input).
    gate                       varchar(10)  not null,
    gate_code                  varchar(60),
    -- Current verdict after the state machine; recomputed with the day.
    status                     varchar(20)  not null,
    code                       varchar(60),
    -- Session (= ID of its start event) and work day this event belongs to; null when not applied.
    session_id                 uuid,
    work_date                  date,
    corrected_break_minutes    integer,
    created_by_correction_id   uuid,
    corrected_by_correction_id uuid,
    resolution_decision        varchar(10),
    resolution_corrected_at    timestamptz,
    resolution_note            varchar(500),
    resolved_at                timestamptz,
    resolved_by_user_id        uuid,
    created_at                 timestamptz  not null default now(),
    updated_at                 timestamptz  not null default now(),
    version                    bigint       not null default 0,
    constraint uq_attendance_events_client unique (employee_id, client_event_id),
    constraint ck_attendance_events_source check (source in ('DEVICE', 'SYSTEM', 'CORRECTION')),
    constraint ck_attendance_events_type check (type in
        ('WORK_START', 'BREAK_START', 'BREAK_END', 'WORK_STOP', 'VOID', 'LIMIT_CONFIRMED')),
    constraint ck_attendance_events_gate check (gate in ('ACCEPT', 'REVIEW', 'REJECT')),
    constraint ck_attendance_events_status check (status in ('ACCEPTED', 'REJECTED', 'NEEDS_REVIEW', 'VOIDED')),
    constraint ck_attendance_events_effective check (effective_at = coalesce(corrected_occurred_at, occurred_at)),
    constraint ck_attendance_events_skew check (clock_skew_seconds is null or client_sent_at is not null),
    constraint ck_attendance_events_location_status check (
        location_status is null or location_status in ('CAPTURED', 'UNAVAILABLE', 'PERMISSION_DENIED')),
    -- Location only at start and stop; coordinates only when captured.
    constraint ck_attendance_events_location_types check (
        location_status is null or type in ('WORK_START', 'WORK_STOP')),
    constraint ck_attendance_events_coordinates check (
        (latitude is null) = (longitude is null) and (latitude is null or location_status = 'CAPTURED')),
    constraint ck_attendance_events_location_details check (
        location_status is not null or (accuracy_meters is null and address is null)),
    constraint ck_attendance_events_latitude check (latitude is null or latitude between -90 and 90),
    constraint ck_attendance_events_longitude check (longitude is null or longitude between -180 and 180),
    constraint ck_attendance_events_accuracy check (accuracy_meters is null or accuracy_meters >= 0),
    constraint ck_attendance_events_void check (voids_client_event_id is null or type = 'VOID'),
    constraint ck_attendance_events_job_site check (job_site_id is null or type = 'WORK_START'),
    constraint ck_attendance_events_break_override check (
        corrected_break_minutes is null or (type = 'WORK_START' and corrected_break_minutes between 0 and 1440)),
    constraint ck_attendance_events_resolution check (
        resolution_decision is null or resolution_decision in ('ACCEPT', 'REJECT')),
    constraint ck_attendance_events_resolved check ((resolution_decision is null) = (resolved_at is null)),
    constraint ck_attendance_events_session check ((session_id is null) = (work_date is null))
);

create index ix_attendance_events_employee_effective on attendance_events (employee_id, effective_at);
create index ix_attendance_events_status on attendance_events (status, occurred_at);
create index ix_attendance_events_session on attendance_events (session_id);

-- Projection: one row per working session, keyed by the ID of its start event. Rebuilt by the server;
-- never edited directly.
create table work_sessions (
    id                     uuid primary key references attendance_events (id),
    employee_id            uuid        not null references employees (id),
    -- The day the session started, in the employee's time zone; a session crossing midnight belongs to it.
    work_date              date        not null,
    started_at             timestamptz not null,
    ended_at               timestamptz,
    -- OPEN, STOPPED (by the employee or a correction) or AUTO_STOPPED (system stop: missing clock-out).
    end_kind               varchar(20) not null,
    stop_event_id          uuid references attendance_events (id),
    job_site_id            uuid,
    start_location_status  varchar(20),
    stop_location_status   varchar(20),
    break_override_minutes integer,
    limit_confirmed        boolean     not null default false,
    needs_review           boolean     not null default false,
    corrected              boolean     not null default false,
    -- Still open past the point where it would have been stopped (auto-stop disabled by policy).
    overdue                boolean     not null default false,
    updated_at             timestamptz not null default now(),
    constraint ck_work_sessions_end_kind check (end_kind in ('OPEN', 'STOPPED', 'AUTO_STOPPED')),
    constraint ck_work_sessions_open check ((end_kind = 'OPEN') = (ended_at is null)),
    constraint ck_work_sessions_stop_event check ((ended_at is null) = (stop_event_id is null)),
    constraint ck_work_sessions_times check (ended_at is null or ended_at >= started_at),
    constraint ck_work_sessions_break_override check (
        break_override_minutes is null or break_override_minutes between 0 and 1440),
    constraint ck_work_sessions_overdue check (not overdue or end_kind = 'OPEN')
);

-- At most one open session per employee.
create unique index ux_work_sessions_one_open on work_sessions (employee_id) where ended_at is null;
create index ix_work_sessions_employee_date on work_sessions (employee_id, work_date);
create index ix_work_sessions_employee_started on work_sessions (employee_id, started_at);
create index ix_work_sessions_job_site_date on work_sessions (job_site_id, work_date);
create index ix_work_sessions_stop_event on work_sessions (stop_event_id);
create index ix_work_sessions_end_kind on work_sessions (end_kind) where end_kind <> 'STOPPED';

-- Breaks of a session, oldest first. Breaks shorter than the policy minimum are not kept.
create table work_session_breaks (
    session_id uuid        not null references work_sessions (id) on delete cascade,
    position   integer     not null,
    started_at timestamptz not null,
    ended_at   timestamptz,
    primary key (session_id, position),
    constraint ck_work_session_breaks_position check (position >= 0),
    constraint ck_work_session_breaks_times check (ended_at is null or ended_at >= started_at)
);

-- Alerts the scheduled jobs publish once per session (DailyLimitReached, MissedClockOutDetected).
-- The insert decides who publishes, so restarts and several instances never publish twice.
create table attendance_alerts (
    session_id uuid        not null references attendance_events (id),
    kind       varchar(30) not null,
    created_at timestamptz not null,
    primary key (session_id, kind),
    constraint ck_attendance_alerts_kind check (kind in ('DAILY_LIMIT_REACHED', 'MISSED_CLOCK_OUT'))
);
