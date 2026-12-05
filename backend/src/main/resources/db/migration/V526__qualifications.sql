-- Qualifications and certificates with expiry. The status (valid, expiring soon, expired) is derived from
-- expires_on, the type's reminder lead time and the employee's today; it is never stored.

create table qualification_types (
    id                      uuid         primary key default uuidv7(),
    name                    varchar(120) not null,
    description             varchar(500),
    default_validity_months integer,
    reminder_days           integer      not null default 30,
    active                  boolean      not null default true,
    created_at              timestamptz  not null default now(),
    updated_at              timestamptz  not null default now(),
    version                 bigint       not null default 0,
    constraint ck_qualification_types_name check (char_length(btrim(name)) between 1 and 120),
    constraint ck_qualification_types_validity check (default_validity_months between 1 and 240),
    constraint ck_qualification_types_reminder check (reminder_days between 0 and 365)
);

create unique index uq_qualification_types_name on qualification_types (lower(name));

create table qualifications (
    id                   uuid          primary key default uuidv7(),
    employee_id          uuid          not null references employees (id),
    type_id              uuid          not null references qualification_types (id),
    issued_on            date          not null,
    expires_on           date,
    certificate_number   varchar(80),
    issuer               varchar(120),
    notes                varchar(1000),
    document_id          uuid          references documents (id),
    -- Reminder bookkeeping of the daily job: set once per state; cleared when expires_on changes.
    expiring_notified_at timestamptz,
    expired_notified_at  timestamptz,
    created_by_user_id   uuid          not null references users (id),
    created_at           timestamptz   not null,
    updated_at           timestamptz   not null,
    version              bigint        not null default 0,
    constraint ck_qualifications_dates check (expires_on is null or expires_on >= issued_on)
);

create index ix_qualifications_employee on qualifications (employee_id);
create index ix_qualifications_type on qualifications (type_id);
create index ix_qualifications_expires on qualifications (expires_on);
create index ix_qualifications_document on qualifications (document_id);
