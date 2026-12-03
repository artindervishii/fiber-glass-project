-- Dashboard alerts for reviewers. One row per matter (a leave request, a missed clock-out, a sync problem); who
-- sees it is decided when it is read, from the reader's scope for the review permission named in `permission`
-- (e.g. LEAVE_APPROVE), so a supervisor who joins a team later sees its open alerts and one who leaves stops
-- seeing them. Read state is kept per user.
create table admin_alerts (
    id                uuid primary key default uuidv7(),
    type              varchar(40)  not null,
    category          varchar(20)  not null,
    permission        varchar(60)  not null,
    employee_id       uuid         not null references employees (id) on delete cascade,
    recipient_user_id uuid references users (id) on delete cascade,
    params            jsonb        not null default '{}',
    target_type       varchar(30)  not null,
    target_id         uuid,
    target_date       date,
    source_key        varchar(100) not null,
    created_at        timestamptz  not null,
    resolved_at       timestamptz,
    constraint ck_admin_alerts_type check (type in ('LEAVE_REQUEST_SUBMITTED', 'CORRECTION_SUBMITTED',
        'ATTENDANCE_NEEDS_REVIEW', 'SYNC_PROBLEM', 'MISSED_CLOCK_OUT', 'WEEK_REOPENED')),
    constraint ck_admin_alerts_category check (category in ('REQUESTS', 'ATTENDANCE', 'SYSTEM')),
    constraint ck_admin_alerts_target check (target_type in ('LEAVE_REQUEST', 'TIME_CORRECTION', 'ATTENDANCE_EVENT',
        'EMPLOYEE_DAY', 'EMPLOYEE_WEEK')),
    constraint ck_admin_alerts_permission check (permission in ('LEAVE_APPROVE', 'CORRECTIONS_APPROVE',
        'ATTENDANCE_RESOLVE', 'TIMESHEETS_APPROVE'))
);

-- The same matter raises at most one open alert; a matter that comes back after it was resolved raises a new one.
create unique index ux_admin_alerts_open_source on admin_alerts (source_key) where resolved_at is null;
create index ix_admin_alerts_created on admin_alerts (created_at desc);
create index ix_admin_alerts_employee on admin_alerts (employee_id);
create index ix_admin_alerts_recipient on admin_alerts (recipient_user_id) where recipient_user_id is not null;
create index ix_admin_alerts_target on admin_alerts (target_type, target_id) where target_id is not null;

create table admin_alert_reads (
    alert_id uuid        not null references admin_alerts (id) on delete cascade,
    user_id  uuid        not null references users (id) on delete cascade,
    read_at  timestamptz not null,
    primary key (alert_id, user_id)
);

create index ix_admin_alert_reads_user on admin_alert_reads (user_id);
