-- Safety briefings (Sicherheitsunterweisungen, § 12 ArbSchG / DGUV Vorschrift 1): content with a contact person and
-- optional comprehension questions, sent to an audience; each recipient confirms in the app.

-- PDFs attached to briefings. The file is in document storage (outside any web root) under storage_key and is
-- served only through the briefing endpoints.
create table briefing_attachments (
    id                  uuid         primary key default uuidv7(),
    file_name           varchar(255) not null,
    content_type        varchar(100) not null,
    size_bytes          bigint       not null,
    sha256              varchar(64)  not null,
    storage_key         varchar(150) not null,
    uploaded_by_user_id uuid         not null references users (id),
    uploaded_at         timestamptz  not null,
    constraint uq_briefing_attachments_key unique (storage_key),
    constraint ck_briefing_attachments_size check (size_bytes > 0)
);

create table briefings (
    id                     uuid          primary key default uuidv7(),
    status                 varchar(10)   not null,
    title                  varchar(160)  not null,
    content                text          not null,
    content_updated_at     timestamptz   not null,
    contact_employee_id    uuid          references employees (id),
    contact_name           varchar(120),
    contact_phone          varchar(40),
    audience_type          varchar(10)   not null,
    due_on                 date          not null,
    repeat_every_months    integer,
    -- [{ id, text, options: [{ id, text }], correctOptionId }], at most 5
    questions              jsonb         not null default '[]',
    attachment_id          uuid          references briefing_attachments (id),
    previous_briefing_id   uuid          references briefings (id),
    published_at           timestamptz,
    archived_at            timestamptz,
    last_reminded_at       timestamptz,
    overdue_alerted_on     date,
    created_by_user_id     uuid          not null references users (id),
    created_by_employee_id uuid          references employees (id),
    created_at             timestamptz   not null,
    updated_at             timestamptz   not null,
    version                bigint        not null default 0,
    constraint ck_briefings_status check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    constraint ck_briefings_audience check (audience_type in ('ALL', 'TEAMS', 'EMPLOYEES')),
    constraint ck_briefings_title check (char_length(btrim(title)) between 1 and 160),
    constraint ck_briefings_content check (char_length(content) between 1 and 20000),
    constraint ck_briefings_contact check (contact_employee_id is not null or contact_name is not null),
    constraint ck_briefings_repeat check (repeat_every_months between 1 and 36),
    constraint ck_briefings_published check (status = 'DRAFT' or published_at is not null),
    constraint ck_briefings_questions check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 5)
);

-- A briefing has at most one successor (the next yearly round).
create unique index uq_briefings_previous on briefings (previous_briefing_id) where previous_briefing_id is not null;
create index ix_briefings_status_due on briefings (status, due_on);
create index ix_briefings_attachment on briefings (attachment_id);
create index ix_briefings_contact on briefings (contact_employee_id);

create table briefing_audience_teams (
    briefing_id uuid not null references briefings (id) on delete cascade,
    team_id     uuid not null references teams (id),
    primary key (briefing_id, team_id)
);

create index ix_briefing_audience_teams_team on briefing_audience_teams (team_id);

create table briefing_audience_employees (
    briefing_id uuid not null references briefings (id) on delete cascade,
    employee_id uuid not null references employees (id),
    primary key (briefing_id, employee_id)
);

create index ix_briefing_audience_employees_employee on briefing_audience_employees (employee_id);

-- Who has to confirm a published briefing. Fixed when it is published; people who join later are added.
create table briefing_recipients (
    id                    uuid        primary key default uuidv7(),
    briefing_id           uuid        not null references briefings (id) on delete cascade,
    employee_id           uuid        not null references employees (id),
    added_at              timestamptz not null,
    confirmed_at          timestamptz,
    attempts              integer     not null default 0,
    -- Reminder bookkeeping of the daily job; cleared when the due date changes.
    due_soon_reminded_at  timestamptz,
    overdue_reminded_at   timestamptz,
    version               bigint      not null default 0,
    constraint uq_briefing_recipients unique (briefing_id, employee_id),
    constraint ck_briefing_recipients_attempts check (attempts >= 0)
);

create index ix_briefing_recipients_employee on briefing_recipients (employee_id);
