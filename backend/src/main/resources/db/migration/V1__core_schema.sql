-- Core schema: identity, auth, organisation, scheduling, company settings and audit.
-- Instants are timestamptz (stored UTC), calendar days are date, durations are integer minutes.
-- Primary keys are UUIDs; the application generates them, uuidv7() covers rows inserted by SQL.

-- ---------------------------------------------------------------------------
-- Users, roles and permissions
-- ---------------------------------------------------------------------------

create table users (
    id                    uuid primary key default uuidv7(),
    email                 varchar(254),
    password_hash         varchar(255) not null,
    status                varchar(20)  not null,
    failed_login_attempts integer      not null default 0,
    locked_until          timestamptz,
    must_change_password  boolean      not null default false,
    password_changed_at   timestamptz,
    last_login_at         timestamptz,
    created_at            timestamptz  not null default now(),
    updated_at            timestamptz  not null default now(),
    version               bigint       not null default 0,
    constraint ck_users_status check (status in ('ACTIVE', 'DISABLED')),
    constraint ck_users_failed_attempts check (failed_login_attempts >= 0)
);

-- Login is case-insensitive on email.
create unique index ux_users_email on users (lower(email)) where email is not null;

create table roles (
    id          uuid primary key default uuidv7(),
    code        varchar(50)  not null,
    name        varchar(100) not null,
    description varchar(500),
    system      boolean      not null default false,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    version     bigint       not null default 0,
    constraint uq_roles_code unique (code),
    constraint ck_roles_code check (code ~ '^[A-Z][A-Z0-9_]*$')
);

create table permissions (
    id          uuid primary key default uuidv7(),
    code        varchar(100) not null,
    description varchar(500) not null,
    constraint uq_permissions_code unique (code),
    constraint ck_permissions_code check (code ~ '^[a-z][a-z0-9_.]*$')
);

create table role_permissions (
    role_id       uuid not null references roles (id) on delete cascade,
    permission_id uuid not null references permissions (id) on delete cascade,
    primary key (role_id, permission_id)
);

create index ix_role_permissions_permission on role_permissions (permission_id);

create table user_roles (
    user_id uuid not null references users (id) on delete cascade,
    role_id uuid not null references roles (id),
    primary key (user_id, role_id)
);

create index ix_user_roles_role on user_roles (role_id);

-- Opaque refresh tokens, stored as SHA-256 hashes. A family is one login on one device;
-- reusing a rotated token revokes the whole family.
create table refresh_tokens (
    id             uuid primary key default uuidv7(),
    user_id        uuid         not null references users (id) on delete cascade,
    token_hash     varchar(64)  not null,
    family_id      uuid         not null,
    device_id      varchar(100) not null,
    device_name    varchar(200),
    issued_at      timestamptz  not null,
    expires_at     timestamptz  not null,
    revoked_at     timestamptz,
    revoked_reason varchar(30),
    replaced_by_id uuid references refresh_tokens (id),
    constraint uq_refresh_tokens_hash unique (token_hash),
    constraint ck_refresh_tokens_expiry check (expires_at > issued_at),
    constraint ck_refresh_tokens_revoked check ((revoked_at is null) = (revoked_reason is null)),
    constraint ck_refresh_tokens_reason check (revoked_reason in
        ('ROTATED', 'LOGOUT', 'REUSE_DETECTED', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'ACCOUNT_DISABLED'))
);

create index ix_refresh_tokens_user on refresh_tokens (user_id);
create index ix_refresh_tokens_family on refresh_tokens (family_id);
create index ix_refresh_tokens_expires on refresh_tokens (expires_at);
create index ix_refresh_tokens_replaced_by on refresh_tokens (replaced_by_id);

-- ---------------------------------------------------------------------------
-- Work schedules (contracted hours)
-- ---------------------------------------------------------------------------

create table work_schedules (
    id          uuid primary key default uuidv7(),
    name        varchar(100) not null,
    description varchar(500),
    active      boolean      not null default true,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    version     bigint       not null default 0,
    constraint uq_work_schedules_name unique (name)
);

-- ISO day of week: 1 = Monday ... 7 = Sunday. A missing day means 0 target minutes.
create table work_schedule_days (
    work_schedule_id uuid    not null references work_schedules (id) on delete cascade,
    day_of_week      integer not null,
    target_minutes   integer not null,
    primary key (work_schedule_id, day_of_week),
    constraint ck_work_schedule_days_dow check (day_of_week between 1 and 7),
    constraint ck_work_schedule_days_minutes check (target_minutes between 0 and 1440)
);

-- ---------------------------------------------------------------------------
-- Employees and preferences
-- ---------------------------------------------------------------------------

create table employees (
    id               uuid primary key default uuidv7(),
    user_id          uuid references users (id),
    employee_number  varchar(30)  not null,
    first_name       varchar(100) not null,
    last_name        varchar(100) not null,
    email            varchar(254),
    phone            varchar(50),
    job_title        varchar(150),
    time_zone        varchar(64)  not null,
    holiday_region   varchar(10)  not null,
    work_schedule_id uuid         not null references work_schedules (id),
    active           boolean      not null default true,
    hired_on         date,
    left_on          date,
    created_at       timestamptz  not null default now(),
    updated_at       timestamptz  not null default now(),
    version          bigint       not null default 0,
    constraint uq_employees_user unique (user_id),
    constraint ck_employees_dates check (left_on is null or hired_on is null or left_on >= hired_on)
);

create unique index ux_employees_number_ci on employees (lower(employee_number));
create unique index ux_employees_email on employees (lower(email)) where email is not null;
create index ix_employees_work_schedule on employees (work_schedule_id);
create index ix_employees_name on employees (last_name, first_name);

create table user_preferences (
    user_id                    uuid primary key references users (id) on delete cascade,
    language                   varchar(5)  not null,
    notify_leave_updates       boolean     not null default true,
    notify_correction_updates  boolean     not null default true,
    notify_clock_out_reminders boolean     not null default true,
    notify_company_news        boolean     not null default true,
    notify_sync_problems       boolean     not null default true,
    -- Quiet hours mute pushes except timer reminders (clock-out / limit checks).
    quiet_hours_enabled        boolean     not null default false,
    quiet_hours_start          time        not null default '20:00',
    quiet_hours_end            time        not null default '05:30',
    updated_at                 timestamptz not null default now(),
    version                    bigint      not null default 0,
    constraint ck_user_preferences_language check (language in ('en', 'de', 'sq'))
);

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------

create table teams (
    id          uuid primary key default uuidv7(),
    name        varchar(100) not null,
    description varchar(500),
    active      boolean      not null default true,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    version     bigint       not null default 0,
    constraint uq_teams_name unique (name)
);

-- An employee belongs to at most one team.
create table team_members (
    team_id     uuid not null references teams (id) on delete cascade,
    employee_id uuid not null references employees (id) on delete cascade,
    primary key (team_id, employee_id),
    constraint uq_team_members_employee unique (employee_id)
);

-- A supervisor may lead several teams; a team may have several supervisors.
create table team_supervisors (
    team_id     uuid not null references teams (id) on delete cascade,
    employee_id uuid not null references employees (id) on delete cascade,
    primary key (team_id, employee_id)
);

create index ix_team_supervisors_employee on team_supervisors (employee_id);

-- ---------------------------------------------------------------------------
-- Projects, job sites and assignments
-- ---------------------------------------------------------------------------

create table projects (
    id          uuid primary key default uuidv7(),
    code        varchar(30)  not null,
    name        varchar(150) not null,
    description varchar(1000),
    client_name varchar(150),
    status      varchar(20)  not null,
    starts_on   date,
    ends_on     date,
    created_at  timestamptz  not null default now(),
    updated_at  timestamptz  not null default now(),
    version     bigint       not null default 0,
    constraint uq_projects_code unique (code),
    constraint ck_projects_status check (status in ('PLANNED', 'ACTIVE', 'COMPLETED', 'ARCHIVED')),
    constraint ck_projects_dates check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create table job_sites (
    id           uuid primary key default uuidv7(),
    project_id   uuid         not null references projects (id),
    name         varchar(150) not null,
    description  varchar(255),
    address_line varchar(255),
    postal_code  varchar(20),
    city         varchar(100),
    country_code varchar(2),
    latitude     double precision,
    longitude    double precision,
    active       boolean      not null default true,
    created_at   timestamptz  not null default now(),
    updated_at   timestamptz  not null default now(),
    version      bigint       not null default 0,
    constraint uq_job_sites_project_name unique (project_id, name),
    -- Target of the composite FK from employee_assignments.
    constraint uq_job_sites_id_project unique (id, project_id),
    constraint ck_job_sites_latitude check (latitude is null or latitude between -90 and 90),
    constraint ck_job_sites_longitude check (longitude is null or longitude between -180 and 180),
    constraint ck_job_sites_coordinates check ((latitude is null) = (longitude is null)),
    constraint ck_job_sites_country check (country_code is null or country_code ~ '^[A-Z]{2}$')
);

create index ix_job_sites_project on job_sites (project_id);

-- Employee ↔ project (optionally a specific job site of that project) for a date range.
create table employee_assignments (
    id          uuid primary key default uuidv7(),
    employee_id uuid        not null references employees (id) on delete cascade,
    project_id  uuid        not null references projects (id),
    job_site_id uuid,
    valid_from  date        not null,
    valid_to    date,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    version     bigint      not null default 0,
    constraint fk_employee_assignments_job_site foreign key (job_site_id, project_id)
        references job_sites (id, project_id),
    constraint ck_employee_assignments_dates check (valid_to is null or valid_to >= valid_from)
);

create index ix_employee_assignments_employee on employee_assignments (employee_id, valid_from, valid_to);
create index ix_employee_assignments_project on employee_assignments (project_id);
create index ix_employee_assignments_job_site on employee_assignments (job_site_id);

-- ---------------------------------------------------------------------------
-- Public holidays
-- ---------------------------------------------------------------------------

-- Region codes follow ISO 3166-2 (e.g. DE-SN). A region's rows include the national holidays.
create table public_holidays (
    id           uuid primary key default uuidv7(),
    region       varchar(10)  not null,
    holiday_date date         not null,
    name         varchar(150) not null,
    created_at   timestamptz  not null default now(),
    updated_at   timestamptz  not null default now(),
    version      bigint       not null default 0,
    constraint uq_public_holidays_region_date unique (region, holiday_date),
    constraint ck_public_holidays_region check (region ~ '^[A-Z]{2}(-[A-Z0-9]{1,3})?$')
);

create index ix_public_holidays_date on public_holidays (holiday_date);

-- ---------------------------------------------------------------------------
-- Company settings (exactly one row). All business policies are editable here.
-- ---------------------------------------------------------------------------

create table company_settings (
    id                                 integer primary key default 1,
    company_name                       varchar(200) not null,
    company_city                       varchar(100),
    support_phone                      varchar(50),
    support_email                      varchar(254),
    default_time_zone                  varchar(64)  not null,
    default_holiday_region             varchar(10)  not null,
    default_language                   varchar(5)   not null,
    default_work_schedule_id           uuid references work_schedules (id),
    -- Labour rules (German ArbZG by default)
    break_after_minutes                integer      not null,
    break_required_minutes             integer      not null,
    extended_break_after_minutes       integer      not null,
    extended_break_required_minutes    integer      not null,
    min_break_seconds                  integer      not null,
    daily_limit_minutes                integer      not null,
    near_limit_minutes                 integer      not null,
    overtime_rule                      varchar(30)  not null,
    large_clock_skew_minutes           integer      not null,
    -- Leave
    annual_leave_days                  integer      not null,
    leave_carry_over_expiry_month      integer      not null,
    leave_carry_over_expiry_day        integer      not null,
    leave_half_days_allowed            boolean      not null default false,
    sick_certificate_required_from_day integer      not null,
    sick_certificate_max_bytes         integer      not null,
    updated_at                         timestamptz  not null default now(),
    version                            bigint       not null default 0,
    constraint ck_company_settings_singleton check (id = 1),
    constraint ck_company_settings_language check (default_language in ('en', 'de', 'sq')),
    constraint ck_company_settings_breaks check (
        break_after_minutes > 0 and break_required_minutes >= 0
        and extended_break_after_minutes >= break_after_minutes
        and extended_break_required_minutes >= break_required_minutes),
    constraint ck_company_settings_min_break check (min_break_seconds >= 0),
    constraint ck_company_settings_limits check (
        daily_limit_minutes between 1 and 1440 and near_limit_minutes between 1 and daily_limit_minutes),
    constraint ck_company_settings_overtime check (overtime_rule in ('AFTER_DAILY_TARGET', 'AFTER_WEEKLY_TARGET')),
    constraint ck_company_settings_skew check (large_clock_skew_minutes > 0),
    constraint ck_company_settings_leave check (annual_leave_days between 0 and 366),
    constraint ck_company_settings_carry_over check (
        leave_carry_over_expiry_month between 1 and 12 and leave_carry_over_expiry_day between 1 and 31),
    constraint ck_company_settings_certificate check (
        sick_certificate_required_from_day >= 1 and sick_certificate_max_bytes > 0)
);

-- ---------------------------------------------------------------------------
-- Audit trail. Actor and subject are plain UUIDs so history survives account removal.
-- details holds IDs and changed field names/values, never secrets or medical content.
-- ---------------------------------------------------------------------------

create table audit_events (
    id                  uuid primary key default uuidv7(),
    occurred_at         timestamptz  not null,
    actor_user_id       uuid,
    action              varchar(100) not null,
    entity_type         varchar(60)  not null,
    entity_id           uuid,
    subject_employee_id uuid,
    request_id          varchar(64),
    details             jsonb
);

create index ix_audit_events_occurred on audit_events (occurred_at);
create index ix_audit_events_entity on audit_events (entity_type, entity_id, occurred_at);
create index ix_audit_events_subject on audit_events (subject_employee_id, occurred_at);
create index ix_audit_events_actor on audit_events (actor_user_id, occurred_at);
