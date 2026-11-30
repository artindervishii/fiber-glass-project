-- Time correction requests. The original recorded values are kept next to the requested ones; an approval
-- changes the attendance events (never the original timestamps) and recomputes the day.

create table time_corrections (
    id                       uuid primary key default uuidv7(),
    employee_id              uuid         not null references employees (id),
    work_date                date         not null,
    -- Session (= ID of its start event in attendance) at submission; null for a forgotten whole session.
    session_id               uuid,
    type                     varchar(20)  not null,
    reason_code              varchar(30)  not null,
    note                     varchar(500),
    status                   varchar(20)  not null,
    original_start_at        timestamptz,
    original_end_at          timestamptz,
    original_break_minutes   integer,
    requested_start_at       timestamptz,
    requested_end_at         timestamptz,
    requested_break_minutes  integer,
    requested_worked_minutes integer,
    proposal_start_at        timestamptz,
    proposal_end_at          timestamptz,
    proposal_break_minutes   integer,
    submitted_at             timestamptz  not null,
    cancelled_at             timestamptz,
    decided_at               timestamptz,
    decided_by_user_id       uuid,
    response                 varchar(500),
    -- Session changed or created by the approval.
    applied_session_id       uuid,
    created_at               timestamptz  not null default now(),
    updated_at               timestamptz  not null default now(),
    version                  bigint       not null default 0,
    constraint ck_time_corrections_type check (type in ('MISSING_START', 'MISSING_END', 'WRONG_TIMES', 'WRONG_BREAK')),
    constraint ck_time_corrections_reason check (reason_code in
        ('FORGOT_TO_START', 'FORGOT_TO_STOP', 'FORGOT_BREAK', 'BATTERY_EMPTY', 'NO_SIGNAL', 'OTHER')),
    constraint ck_time_corrections_status check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    constraint ck_time_corrections_requested check (
        requested_start_at is not null or requested_end_at is not null or requested_break_minutes is not null),
    constraint ck_time_corrections_requested_times check (
        requested_start_at is null or requested_end_at is null or requested_end_at > requested_start_at),
    constraint ck_time_corrections_proposal_times check (
        proposal_start_at is null or proposal_end_at is null or proposal_end_at > proposal_start_at),
    constraint ck_time_corrections_breaks check (
        (original_break_minutes is null or original_break_minutes between 0 and 1440)
        and (requested_break_minutes is null or requested_break_minutes between 0 and 1440)
        and (proposal_break_minutes is null or proposal_break_minutes between 0 and 1440)),
    constraint ck_time_corrections_worked check (requested_worked_minutes is null or requested_worked_minutes >= 0),
    constraint ck_time_corrections_decided check (
        (status in ('APPROVED', 'REJECTED')) = (decided_at is not null and decided_by_user_id is not null)),
    constraint ck_time_corrections_cancelled check ((status = 'CANCELLED') = (cancelled_at is not null)),
    constraint ck_time_corrections_applied check (applied_session_id is null or status = 'APPROVED'),
    constraint ck_time_corrections_proposal check (
        status = 'REJECTED' or (proposal_start_at is null and proposal_end_at is null and proposal_break_minutes is null))
);

create index ix_time_corrections_employee on time_corrections (employee_id, submitted_at);
create index ix_time_corrections_employee_date on time_corrections (employee_id, work_date);
create index ix_time_corrections_status on time_corrections (status, submitted_at);
create index ix_time_corrections_session on time_corrections (session_id);

-- One pending request per session.
create unique index ux_time_corrections_pending_session on time_corrections (session_id)
    where status = 'PENDING' and session_id is not null;
