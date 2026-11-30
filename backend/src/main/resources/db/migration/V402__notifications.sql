-- Notification centre, push delivery (Expo) and announcements.

-- In-app notifications of one employee. System notifications are localised by the app from type + params;
-- announcements carry their own title and body. source_key makes event handling idempotent.
create table notifications (
    id            uuid primary key default uuidv7(),
    employee_id   uuid         not null references employees (id) on delete cascade,
    type          varchar(30)  not null,
    params        jsonb        not null default '{}',
    title         varchar(120),
    body          varchar(2000),
    target_screen varchar(30)  not null,
    target_id     uuid,
    target_date   date,
    source_key    varchar(100),
    created_at    timestamptz  not null,
    read_at       timestamptz,
    constraint ck_notifications_type check (type in ('LEAVE_APPROVED', 'LEAVE_REJECTED', 'CORRECTION_APPROVED',
        'CORRECTION_REJECTED', 'MISSED_CLOCK_OUT', 'ANNOUNCEMENT', 'TEAM_UPDATE', 'SYNC_PROBLEM')),
    constraint ck_notifications_target check (target_screen in ('LEAVE_REQUEST', 'TIME_CORRECTION', 'DAY', 'HOME',
        'ANNOUNCEMENT'))
);

create index ix_notifications_employee_created on notifications (employee_id, created_at desc);
create index ix_notifications_employee_unread on notifications (employee_id) where read_at is null;
create unique index ux_notifications_source on notifications (employee_id, source_key) where source_key is not null;

-- Push registrations. A device belongs to at most one user (registering it as another user moves it), and a
-- push token to one registration only, so a phone that changes hands never receives the previous user's pushes.
create table push_devices (
    id          uuid primary key default uuidv7(),
    user_id     uuid         not null references users (id) on delete cascade,
    employee_id uuid         not null references employees (id) on delete cascade,
    device_id   varchar(100) not null,
    platform    varchar(10)  not null,
    push_token  varchar(255),
    app_version varchar(30)  not null,
    created_at  timestamptz  not null,
    updated_at  timestamptz  not null,
    version     bigint       not null default 0,
    constraint uq_push_devices_device unique (device_id),
    constraint ck_push_devices_platform check (platform in ('ANDROID', 'IOS'))
);

create unique index ux_push_devices_token on push_devices (push_token) where push_token is not null;
create index ix_push_devices_user on push_devices (user_id);
create index ix_push_devices_employee on push_devices (employee_id);

-- Pushes waiting to be sent (transactional outbox). Texts are already localised and generic.
create table push_outbox (
    id              uuid primary key default uuidv7(),
    employee_id     uuid         not null references employees (id) on delete cascade,
    notification_id uuid references notifications (id) on delete cascade,
    title           varchar(120) not null,
    body            varchar(300) not null,
    data            jsonb        not null default '{}',
    created_at      timestamptz  not null,
    attempts        integer      not null default 0,
    next_attempt_at timestamptz  not null,
    constraint ck_push_outbox_attempts check (attempts >= 0)
);

create index ix_push_outbox_due on push_outbox (next_attempt_at);
create index ix_push_outbox_employee on push_outbox (employee_id);
create index ix_push_outbox_notification on push_outbox (notification_id);

-- Expo push tickets whose receipts are still to be checked (DeviceNotRegistered removes the device).
create table push_tickets (
    ticket_id  varchar(100) primary key,
    device_id  uuid        not null references push_devices (id) on delete cascade,
    created_at timestamptz not null
);

create index ix_push_tickets_created on push_tickets (created_at);
create index ix_push_tickets_device on push_tickets (device_id);

create table announcements (
    id                       uuid primary key default uuidv7(),
    title                    varchar(120)  not null,
    body                     varchar(2000) not null,
    audience                 varchar(10)   not null,
    published_at             timestamptz   not null,
    published_by_user_id     uuid          not null references users (id),
    published_by_employee_id uuid references employees (id),
    event_starts_at          timestamptz,
    event_ends_at            timestamptz,
    location_name            varchar(150),
    location_address         varchar(255),
    recipient_count          integer       not null default 0,
    constraint ck_announcements_audience check (audience in ('ALL', 'TEAMS')),
    constraint ck_announcements_event check (
        event_ends_at is null or (event_starts_at is not null and event_ends_at >= event_starts_at)),
    constraint ck_announcements_recipients check (recipient_count >= 0)
);

create index ix_announcements_published on announcements (published_at);
create index ix_announcements_published_by_user on announcements (published_by_user_id);
create index ix_announcements_published_by_employee on announcements (published_by_employee_id);

-- Target teams with their names as they were when the announcement was published.
create table announcement_teams (
    announcement_id uuid         not null references announcements (id) on delete cascade,
    team_id         uuid         not null references teams (id),
    team_name       varchar(100) not null,
    primary key (announcement_id, team_id)
);

create index ix_announcement_teams_team on announcement_teams (team_id);

-- The audience as it was when the announcement was published.
create table announcement_recipients (
    announcement_id uuid not null references announcements (id) on delete cascade,
    employee_id     uuid not null references employees (id) on delete cascade,
    primary key (announcement_id, employee_id)
);

create index ix_announcement_recipients_employee on announcement_recipients (employee_id);
