-- Sign-in rules from Settings > Security and account. The defaults keep today's behaviour: passwords of at least
-- 8 characters and a 15-minute lock after 5 failed attempts. Dashboard (WEB) sessions end after 30 minutes
-- without activity, as drawn.
alter table company_settings
    add column password_min_length int not null default 8,
    add column lockout_attempts int not null default 5,
    add column lockout_minutes int not null default 15,
    add column web_idle_timeout_minutes int not null default 30,
    add constraint ck_company_settings_password_min_length check (password_min_length between 8 and 128),
    add constraint ck_company_settings_lockout_attempts check (lockout_attempts between 3 and 20),
    add constraint ck_company_settings_lockout_minutes check (lockout_minutes between 1 and 1440),
    add constraint ck_company_settings_web_idle_timeout check (web_idle_timeout_minutes between 5 and 720);
