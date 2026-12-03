-- Column picking and totals rows on exports; personal report templates ("Save as template").
alter table report_exports
    add column columns        jsonb,
    add column include_totals boolean not null default false;

create table report_templates (
    id             uuid primary key default uuidv7(),
    user_id        uuid         not null references users (id) on delete cascade,
    name           varchar(100) not null,
    report         varchar(40)  not null,
    format         varchar(10),
    parameters     jsonb        not null default '{}',
    columns        jsonb,
    include_totals boolean      not null default false,
    created_at     timestamptz  not null,
    updated_at     timestamptz  not null,
    version        bigint       not null default 0,
    constraint ck_report_templates_name check (length(btrim(name)) > 0),
    constraint ck_report_templates_report check (report in ('TIMESHEET_SUMMARY', 'ATTENDANCE_SESSIONS',
        'LEAVE_REQUESTS', 'LEAVE_BALANCES', 'WORKING_HOURS', 'OVERTIME', 'BREAK_DURATIONS', 'MONTHLY_TIMESHEETS',
        'ABSENCES', 'TEAM_HOURS', 'PROJECT_HOURS', 'PAYROLL_PREPARATION')),
    constraint ck_report_templates_format check (format in ('CSV', 'XLSX', 'PDF'))
);

create unique index ux_report_templates_user_name on report_templates (user_id, lower(name));
