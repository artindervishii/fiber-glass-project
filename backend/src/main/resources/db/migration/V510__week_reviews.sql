-- Weekly hours review: a supervisor approves an employee's ISO week or asks about it. A week nobody has looked at
-- has no row (NOT_REVIEWED). Nothing is locked: an approved correction or a late attendance event for a day of an
-- approved week reopens it.
create table week_reviews (
    id                  uuid primary key default uuidv7(),
    employee_id         uuid          not null references employees (id) on delete cascade,
    week_start          date          not null,
    status              varchar(30)   not null,
    reviewed_at         timestamptz   not null,
    reviewed_by_user_id uuid references users (id) on delete set null,
    message             varchar(1000),
    reopened_at         timestamptz,
    reopen_reason       varchar(30),
    created_at          timestamptz   not null,
    updated_at          timestamptz   not null,
    version             bigint        not null default 0,
    constraint ux_week_reviews_employee_week unique (employee_id, week_start),
    constraint ck_week_reviews_monday check (extract(isodow from week_start) = 1),
    constraint ck_week_reviews_status check (status in ('APPROVED', 'CLARIFICATION_REQUESTED', 'REOPENED')),
    constraint ck_week_reviews_reopen_reason check (reopen_reason in ('CORRECTION_APPROVED', 'ATTENDANCE_CHANGED')),
    constraint ck_week_reviews_reopened check ((status = 'REOPENED') = (reopened_at is not null and reopen_reason is not null)),
    constraint ck_week_reviews_question check (status <> 'CLARIFICATION_REQUESTED' or message is not null)
);

create index ix_week_reviews_week_status on week_reviews (week_start, status);

-- Every approval, question and reopening, oldest first.
create table week_review_history (
    id             uuid primary key default uuidv7(),
    week_review_id uuid          not null references week_reviews (id) on delete cascade,
    action         varchar(30)   not null,
    occurred_at    timestamptz   not null,
    by_user_id     uuid references users (id) on delete set null,
    message        varchar(1000),
    reopen_reason  varchar(30),
    constraint ck_week_review_history_action check (action in ('APPROVED', 'CLARIFICATION_REQUESTED', 'REOPENED')),
    constraint ck_week_review_history_reason check ((action = 'REOPENED') = (reopen_reason is not null)),
    constraint ck_week_review_history_reason_values check (reopen_reason in ('CORRECTION_APPROVED', 'ATTENDANCE_CHANGED'))
);

create index ix_week_review_history_review on week_review_history (week_review_id, occurred_at);
create index ix_week_review_history_user on week_review_history (by_user_id) where by_user_id is not null;
create index ix_week_reviews_reviewer on week_reviews (reviewed_by_user_id) where reviewed_by_user_id is not null;

-- The employee is asked about their week in the app.
alter table notifications drop constraint ck_notifications_type;
alter table notifications add constraint ck_notifications_type check (type in ('LEAVE_APPROVED', 'LEAVE_REJECTED',
    'CORRECTION_APPROVED', 'CORRECTION_REJECTED', 'MISSED_CLOCK_OUT', 'ANNOUNCEMENT', 'TEAM_UPDATE', 'SYNC_PROBLEM',
    'WEEK_CLARIFICATION_REQUESTED'));

-- Deciding on weeks: supervisors for their teams; HR managers and administrators for everyone.
insert into permissions (code, description) values
    ('timesheets.approve.team', 'Approve or question the weekly hours of supervised teams'),
    ('timesheets.approve.all', 'Approve or question the weekly hours of all employees');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code = 'timesheets.approve.team'
where r.code in ('SUPERVISOR', 'SUPER_ADMIN');

insert into role_permissions (role_id, permission_id)
select r.id, p.id from roles r join permissions p on p.code = 'timesheets.approve.all'
where r.code in ('HR_MANAGER', 'ADMIN', 'SUPER_ADMIN');
