-- The dashboard's inactivity sign-out is the sliding window of its refresh tokens: each refresh is valid this long
-- from then on. The default keeps today's 12 hours (V515 shortened it to the drawn 30 minutes). The window is at
-- least one access-token lifetime (15 minutes), or an active session would end at its first refresh.
update company_settings set web_idle_timeout_minutes = 720 where web_idle_timeout_minutes = 30;
update company_settings set web_idle_timeout_minutes = 15 where web_idle_timeout_minutes < 15;
alter table company_settings
    alter column web_idle_timeout_minutes set default 720,
    drop constraint ck_company_settings_web_idle_timeout,
    add constraint ck_company_settings_web_idle_timeout check (web_idle_timeout_minutes between 15 and 720);
