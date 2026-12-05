-- Daily site reports (Bautagesbericht): one per job site and day, written by supervisors in the app. The crew and
-- their hours are not stored here: they are read from attendance when the report is shown.
create table site_reports (
    id                        uuid          primary key default uuidv7(),
    job_site_id               uuid          not null references job_sites (id),
    -- The job site's project when the report was created (for filters and activity suggestions).
    project_id                uuid          not null references projects (id),
    report_date               date          not null,
    status                    varchar(10)   not null,
    author_employee_id        uuid          not null references employees (id),
    weather_condition         varchar(12),
    temperature_c             integer,
    work_performed            text,
    obstructions              text,
    incidents                 text,
    notes                     text,
    submitted_at              timestamptz,
    submitted_by_employee_id  uuid          references employees (id),
    reopened_at               timestamptz,
    reopened_by_user_id       uuid          references users (id),
    created_at                timestamptz   not null,
    updated_at                timestamptz   not null,
    version                   bigint        not null default 0,
    constraint uq_site_reports_site_date unique (job_site_id, report_date),
    constraint ck_site_reports_status check (status in ('DRAFT', 'SUBMITTED')),
    constraint ck_site_reports_submitted check (status = 'DRAFT' or (submitted_at is not null
        and submitted_by_employee_id is not null and work_performed is not null and weather_condition is not null)),
    constraint ck_site_reports_weather check (weather_condition in ('SUNNY', 'CLOUDY', 'RAIN', 'HEAVY_RAIN', 'SNOW',
        'FROST', 'STORM', 'FOG')),
    constraint ck_site_reports_temperature check (temperature_c between -40 and 50),
    constraint ck_site_reports_work check (char_length(work_performed) <= 4000),
    constraint ck_site_reports_obstructions check (char_length(obstructions) <= 2000),
    constraint ck_site_reports_incidents check (char_length(incidents) <= 2000),
    constraint ck_site_reports_notes check (char_length(notes) <= 2000)
);

create index ix_site_reports_date on site_reports (report_date);
create index ix_site_reports_project_date on site_reports (project_id, report_date);
create index ix_site_reports_author on site_reports (author_employee_id);
create index ix_site_reports_submitted_by on site_reports (submitted_by_employee_id);
create index ix_site_reports_reopened_by on site_reports (reopened_by_user_id);

-- Work quantities of a report, in the order they were entered.
create table site_report_quantities (
    report_id   uuid           not null references site_reports (id) on delete cascade,
    position    integer        not null,
    activity    varchar(120)   not null,
    quantity    numeric(9, 2)  not null,
    unit        varchar(12)    not null,
    primary key (report_id, position),
    constraint ck_site_report_quantities_position check (position between 0 and 29),
    constraint ck_site_report_quantities_activity check (char_length(btrim(activity)) between 1 and 120),
    constraint ck_site_report_quantities_quantity check (quantity > 0 and quantity <= 1000000),
    constraint ck_site_report_quantities_unit check (unit in ('METER', 'PIECE', 'SQUARE_METER', 'CUBIC_METER', 'HOUR'))
);

-- Photos of a report. The files are in the document storage under site-photos/, outside any web root, and are
-- served only through the site-report endpoints. JPEG and PNG are re-encoded without metadata on upload.
create table site_report_photos (
    id                       uuid          primary key default uuidv7(),
    report_id                uuid          not null references site_reports (id) on delete cascade,
    caption                  varchar(200),
    content_type             varchar(100)  not null,
    size_bytes               bigint        not null,
    sha256                   varchar(64)   not null,
    storage_key              varchar(150)  not null,
    uploaded_by_employee_id  uuid          not null references employees (id),
    uploaded_at              timestamptz   not null,
    constraint uq_site_report_photos_key unique (storage_key),
    constraint ck_site_report_photos_size check (size_bytes > 0)
);

create index ix_site_report_photos_report on site_report_photos (report_id, uploaded_at);
create index ix_site_report_photos_uploaded_by on site_report_photos (uploaded_by_employee_id);
