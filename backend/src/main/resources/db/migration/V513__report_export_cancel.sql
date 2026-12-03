-- Cancelling a queued or running export, and its progress while it is written.
alter table report_exports drop constraint ck_report_exports_status;
alter table report_exports add constraint ck_report_exports_status
    check (status in ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED', 'CANCELLED'));
alter table report_exports
    add column rows_written  bigint,
    add column expected_rows bigint,
    add constraint ck_report_exports_progress check (rows_written is null or rows_written >= 0);
