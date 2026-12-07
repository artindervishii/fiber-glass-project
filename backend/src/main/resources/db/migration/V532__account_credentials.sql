-- Phase 5: onboarding and password management.
--
-- users.password_state says what the stored password is:
--   SET        the person chose it (sign-in works normally);
--   TEMPORARY  an administrator issued it; it must be changed at the next sign-in and stops working at
--              temporary_password_expires_at;
--   UNSET      nobody knows it (a random value): the account waits for its activation link.
-- must_change_password stays (access tokens and the sign-in response carry it) and always equals TEMPORARY.
alter table users
    add column password_state varchar(20) not null default 'SET',
    add column temporary_password_expires_at timestamptz;

-- Open one-time passwords from before this change get the default lifetime from now on.
update users
set password_state = 'TEMPORARY',
    temporary_password_expires_at = now() + interval '72 hours'
where must_change_password;

-- Invited accounts that never chose a password through any link and never signed in.
update users u
set password_state = 'UNSET'
where not u.must_change_password
  and u.last_login_at is null
  and exists (select 1 from password_tokens t where t.user_id = u.id and t.purpose = 'INVITATION')
  and not exists (select 1 from password_tokens t where t.user_id = u.id and t.used_at is not null);

alter table users
    add constraint ck_users_password_state check (password_state in ('SET', 'TEMPORARY', 'UNSET')),
    add constraint ck_users_must_change_password check (must_change_password = (password_state = 'TEMPORARY')),
    add constraint ck_users_temporary_password_expiry
        check ((temporary_password_expires_at is not null) = (password_state = 'TEMPORARY'));

-- Settings > Security: how long a temporary password and an activation (invitation) link work.
-- 168 hours keeps the earlier fixed invitation lifetime of 7 days.
alter table company_settings
    add column temporary_password_hours int not null default 72,
    add column invitation_validity_hours int not null default 168,
    add constraint ck_company_settings_temporary_password_hours check (temporary_password_hours between 1 and 720),
    add constraint ck_company_settings_invitation_validity_hours check (invitation_validity_hours between 1 and 720);

-- An administrator may copy an activation link to hand it over instead of emailing it (MANUAL). Such a link
-- went to no address, so sent_to is empty for it.
alter table password_tokens
    alter column sent_to drop not null,
    drop constraint ck_password_tokens_delivery,
    add constraint ck_password_tokens_delivery
        check (delivery_status in ('PENDING', 'SENT', 'FAILED', 'NOT_SENT', 'MANUAL')),
    add constraint ck_password_tokens_sent_to check ((sent_to is null) = (delivery_status = 'MANUAL'));

-- Finds deliveries still waiting after a restart (they are then reported as failed).
create index ix_password_tokens_pending_delivery on password_tokens (created_at) where delivery_status = 'PENDING';
