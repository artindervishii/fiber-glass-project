-- Browser sessions (dashboard) get shorter token lifetimes than the app; a refresh keeps the family's type.
alter table refresh_tokens
    add column client_type varchar(10) not null default 'MOBILE',
    add constraint ck_refresh_tokens_client_type check (client_type in ('MOBILE', 'WEB'));
