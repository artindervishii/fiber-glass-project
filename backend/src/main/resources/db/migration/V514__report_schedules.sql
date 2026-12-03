-- Scheduled exports: a stored configuration run as its owner (with the access they hold at run time) at a time of
-- day in the company time zone. Each run is an ordinary export in the owner's history; its owner gets a personal
-- alert (and an email with a link, when mail is configured) once it is ready or has failed. Files are never mailed.
create table report_schedules (
    id             uuid primary key default uuidv7(),
    user_id        uuid         not null references users (id) on delete cascade,
    name           varchar(100) not null,
    report         varchar(40)  not null,
    format         varchar(10)  not null,
    parameters     jsonb        not null default '{}',
    period         varchar(20),
    frequency      varchar(10)  not null,
    day_of_week    smallint,
    day_of_month   smallint,
    time_of_day    time         not null,
    time_zone      varchar(40)  not null,
    columns        jsonb,
    include_totals boolean      not null default false,
    active         boolean      not null default true,
    next_run_at    timestamptz,
    last_run_at    timestamptz,
    last_export_id uuid,
    created_at     timestamptz  not null,
    updated_at     timestamptz  not null,
    version        bigint       not null default 0,
    constraint ck_report_schedules_name check (length(btrim(name)) > 0),
    constraint ck_report_schedules_report check (report in ('TIMESHEET_SUMMARY', 'ATTENDANCE_SESSIONS',
        'LEAVE_REQUESTS', 'LEAVE_BALANCES', 'WORKING_HOURS', 'OVERTIME', 'BREAK_DURATIONS', 'MONTHLY_TIMESHEETS',
        'ABSENCES', 'TEAM_HOURS', 'PROJECT_HOURS', 'PAYROLL_PREPARATION')),
    constraint ck_report_schedules_format check (format in ('CSV', 'XLSX', 'PDF')),
    constraint ck_report_schedules_period check (period in ('PREVIOUS_DAY', 'PREVIOUS_WEEK', 'PREVIOUS_MONTH',
        'CURRENT_YEAR', 'PREVIOUS_YEAR')),
    constraint ck_report_schedules_frequency check (frequency in ('DAILY', 'WEEKLY', 'MONTHLY')),
    constraint ck_report_schedules_day check (
        (frequency = 'DAILY' and day_of_week is null and day_of_month is null)
        or (frequency = 'WEEKLY' and day_of_week between 1 and 7 and day_of_month is null)
        or (frequency = 'MONTHLY' and day_of_month between 1 and 28 and day_of_week is null)),
    constraint ck_report_schedules_next check (not active or next_run_at is not null)
);

create unique index ux_report_schedules_user_name on report_schedules (user_id, lower(name));
create index ix_report_schedules_due on report_schedules (next_run_at) where active;

alter table report_exports
    add column schedule_id uuid references report_schedules (id) on delete set null;
create index ix_report_exports_schedule on report_exports (schedule_id) where schedule_id is not null;

alter table report_schedules
    add constraint fk_report_schedules_last_export foreign key (last_export_id) references report_exports (id)
        on delete set null;

-- Personal alerts: addressed to one user, about no employee and under no review permission.
alter table admin_alerts alter column employee_id drop not null;
alter table admin_alerts alter column permission drop not null;
alter table admin_alerts add constraint ck_admin_alerts_audience check (
    (employee_id is not null and permission is not null)
    or (employee_id is null and permission is null and recipient_user_id is not null));
alter table admin_alerts drop constraint ck_admin_alerts_type;
alter table admin_alerts add constraint ck_admin_alerts_type check (type in ('LEAVE_REQUEST_SUBMITTED',
    'CORRECTION_SUBMITTED', 'ATTENDANCE_NEEDS_REVIEW', 'SYNC_PROBLEM', 'MISSED_CLOCK_OUT',
    'WEEK_REOPENED', 'REPORT_EXPORT_READY', 'REPORT_EXPORT_FAILED'));
alter table admin_alerts drop constraint ck_admin_alerts_target;
alter table admin_alerts add constraint ck_admin_alerts_target check (target_type in ('LEAVE_REQUEST',
    'TIME_CORRECTION', 'ATTENDANCE_EVENT', 'EMPLOYEE_DAY', 'EMPLOYEE_WEEK', 'REPORT_EXPORT'));
