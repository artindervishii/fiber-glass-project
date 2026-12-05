-- A draft may be archived without ever being published, so an ARCHIVED briefing may have no publication time.
-- Readers and recipients only ever see briefings that were published (checked in the service).
alter table briefings drop constraint ck_briefings_published;
alter table briefings add constraint ck_briefings_published
    check (status in ('DRAFT', 'ARCHIVED') or published_at is not null);
