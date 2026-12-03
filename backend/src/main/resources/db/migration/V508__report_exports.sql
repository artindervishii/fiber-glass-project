-- Report exports generated in the background (CSV, XLSX, PDF). The files live in server storage outside any web
-- root (app.reports.storage-path), named by the export ID, and are deleted when the export expires (30 days).
create table report_exports (
    id           uuid primary key default uuidv7(),
    user_id      uuid         not null references users (id) on delete cascade,
    report       varchar(40)  not null,
    format       varchar(10)  not null,
    status       varchar(10)  not null,
    parameters   jsonb        not null default '{}',
    created_at   timestamptz  not null,
    started_at   timestamptz,
    completed_at timestamptz,
    expires_at   timestamptz  not null,
    file_name    varchar(200),
    size_bytes   bigint,
    row_count    bigint,
    failure_code varchar(40),
    constraint ck_report_exports_report check (report in ('TIMESHEET_SUMMARY', 'ATTENDANCE_SESSIONS',
        'LEAVE_REQUESTS', 'LEAVE_BALANCES')),
    constraint ck_report_exports_format check (format in ('CSV', 'XLSX', 'PDF')),
    constraint ck_report_exports_status check (status in ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED')),
    constraint ck_report_exports_ready check (status <> 'READY'
        or (file_name is not null and size_bytes is not null and row_count is not null)),
    constraint ck_report_exports_failed check ((status = 'FAILED') = (failure_code is not null)),
    constraint ck_report_exports_expiry check (expires_at > created_at)
);

create index ix_report_exports_user_created on report_exports (user_id, created_at desc);
create index ix_report_exports_pending on report_exports (status, created_at) where status in ('QUEUED', 'RUNNING');
create index ix_report_exports_expiry on report_exports (expires_at) where status = 'READY';
