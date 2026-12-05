-- In-app notifications about qualifications and safety briefings; they open the qualification list or a briefing.
alter table notifications drop constraint ck_notifications_type;
alter table notifications add constraint ck_notifications_type check (type in ('LEAVE_APPROVED', 'LEAVE_REJECTED',
    'CORRECTION_APPROVED', 'CORRECTION_REJECTED', 'MISSED_CLOCK_OUT', 'ANNOUNCEMENT', 'TEAM_UPDATE', 'SYNC_PROBLEM',
    'WEEK_CLARIFICATION_REQUESTED', 'QUALIFICATION_EXPIRING', 'QUALIFICATION_EXPIRED', 'BRIEFING_ASSIGNED',
    'BRIEFING_REMINDER'));

alter table notifications drop constraint ck_notifications_target;
alter table notifications add constraint ck_notifications_target check (target_screen in ('LEAVE_REQUEST',
    'TIME_CORRECTION', 'DAY', 'HOME', 'ANNOUNCEMENT', 'BRIEFING', 'QUALIFICATIONS'));
