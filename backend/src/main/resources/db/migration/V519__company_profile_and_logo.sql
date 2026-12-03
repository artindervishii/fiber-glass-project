-- Company details from Settings > Company: commercial register and postal address (the city stays company_city),
-- and the logo shown on PDF exports and in the dashboard.
alter table company_settings
    add column commercial_register varchar(100),
    add column address_street      varchar(200),
    add column address_postcode    varchar(20),
    add column address_country     char(2),
    add constraint ck_company_settings_address_country check (address_country ~ '^[A-Z]{2}$');

-- At most one logo. It is kept in the database, never in a web root, and served only through the API.
create table company_logo (
    id           smallint    primary key default 1 check (id = 1),
    content      bytea       not null,
    content_type varchar(20) not null check (content_type in ('image/png', 'image/jpeg')),
    width        int         not null check (width between 256 and 2048),
    height       int         not null check (height between 256 and 2048),
    size_bytes   int         not null check (size_bytes between 1 and 1048576),
    updated_at   timestamptz not null,
    updated_by   uuid        not null
);
