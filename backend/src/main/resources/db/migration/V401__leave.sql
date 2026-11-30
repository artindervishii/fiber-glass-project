-- Leave: balances, requests, the working days each request covers, and attached documents.
-- Leave is date based: start/end and every leave day are calendar dates in the employee's time zone.

-- Needed for the "no overlapping active requests" exclusion constraint (uuid equality inside GiST).
create extension if not exists btree_gist;

-- Entitlement and carry-over per employee and year. A year without a row uses the policy default
-- (company_settings.annual_leave_days) and no carry-over.
create table leave_balances (
    id                uuid primary key default uuidv7(),
    employee_id       uuid        not null references employees (id),
    year              integer     not null,
    entitlement_days  integer     not null,
    carried_over_days integer     not null default 0,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    version           bigint      not null default 0,
    constraint uq_leave_balances_employee_year unique (employee_id, year),
    constraint ck_leave_balances_year check (year between 2000 and 2100),
    constraint ck_leave_balances_days check (
        entitlement_days between 0 and 366 and carried_over_days between 0 and 366)
);

-- Last request number handed out per year ("L-2026-0418"). Incremented with an upsert, so concurrent
-- submissions queue on the year's row and never get the same number.
create table leave_request_counters (
    year        integer primary key,
    last_number integer not null,
    constraint ck_leave_request_counters_year check (year between 2000 and 2100),
    constraint ck_leave_request_counters_number check (last_number > 0)
);

create table leave_requests (
    id                     uuid primary key default uuidv7(),
    request_number         varchar(20)  not null,
    employee_id            uuid         not null references employees (id),
    type                   varchar(20)  not null,
    start_date             date         not null,
    end_date               date         not null,
    working_days           integer      not null,
    unpaid_days            integer      not null default 0,
    note                   varchar(500),
    status                 varchar(20)  not null,
    certificate_required   boolean      not null default false,
    certificate_due_on     date,
    submitted_at           timestamptz  not null,
    decided_at             timestamptz,
    decided_by_user_id     uuid references users (id),
    decided_by_employee_id uuid references employees (id),
    response               varchar(500),
    cancelled_at           timestamptz,
    created_at             timestamptz  not null default now(),
    updated_at             timestamptz  not null default now(),
    version                bigint       not null default 0,
    constraint uq_leave_requests_number unique (request_number),
    constraint ck_leave_requests_number check (request_number ~ '^L-[0-9]{4}-[0-9]{4,}$'),
    constraint ck_leave_requests_type check (type in ('ANNUAL', 'SICK', 'UNPAID', 'OTHER')),
    constraint ck_leave_requests_status check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    constraint ck_leave_requests_range check (end_date >= start_date),
    constraint ck_leave_requests_days check (working_days > 0 and unpaid_days between 0 and working_days),
    constraint ck_leave_requests_unpaid_type check (type = 'ANNUAL' or unpaid_days = 0),
    constraint ck_leave_requests_decided check (
        status not in ('APPROVED', 'REJECTED') or (decided_at is not null and decided_by_user_id is not null)),
    constraint ck_leave_requests_cancelled check ((status = 'CANCELLED') = (cancelled_at is not null)),
    constraint ck_leave_requests_certificate check (certificate_due_on is null or certificate_required),
    -- An employee never has two pending or approved requests on the same day.
    constraint ex_leave_requests_no_overlap exclude using gist (
        employee_id with =,
        daterange(start_date, end_date, '[]') with &&
    ) where (status in ('PENDING', 'APPROVED'))
);

create index ix_leave_requests_employee_dates on leave_requests (employee_id, start_date, end_date);
create index ix_leave_requests_status_submitted on leave_requests (status, submitted_at);
create index ix_leave_requests_decided_by_user on leave_requests (decided_by_user_id);
create index ix_leave_requests_decided_by_employee on leave_requests (decided_by_employee_id);

-- The working days a request covers, fixed when it is submitted. paid = false for unpaid leave and for
-- annual days taken as unpaid because the balance was short.
create table leave_request_days (
    leave_request_id uuid    not null references leave_requests (id) on delete cascade,
    leave_date       date    not null,
    paid             boolean not null,
    primary key (leave_request_id, leave_date)
);

create index ix_leave_request_days_date on leave_request_days (leave_date);

-- Documents attached to a request (e.g. the sick certificate). A document belongs to one request only.
create table leave_request_documents (
    leave_request_id uuid        not null references leave_requests (id) on delete cascade,
    document_id      uuid        not null references documents (id),
    attached_at      timestamptz not null,
    primary key (leave_request_id, document_id),
    constraint uq_leave_request_documents_document unique (document_id)
);
