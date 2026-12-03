-- When a sign-in session (a refresh-token family) began. Rotation copies it to each new token, so it survives the
-- cleanup of a long session's first, expired tokens. Existing families start at their oldest remaining token.
alter table refresh_tokens add column session_started_at timestamptz;

update refresh_tokens t
set session_started_at = f.started_at
from (select family_id, min(issued_at) as started_at from refresh_tokens group by family_id) f
where t.family_id = f.family_id;

alter table refresh_tokens
    alter column session_started_at set not null,
    add constraint ck_refresh_tokens_session_start check (session_started_at <= issued_at);

-- Active sessions of a user (the list in Settings > Security).
create index ix_refresh_tokens_user_active on refresh_tokens (user_id, expires_at) where revoked_at is null;
