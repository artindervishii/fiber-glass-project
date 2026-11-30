-- User decision 2026-11-30: overtime totals count per week by default, as drawn ("25:19 of 40:00", overtime 0:00).
-- Work beyond the week's target from the schedule is overtime; AFTER_DAILY_TARGET stays available as a setting.
-- The live Home chip still appears after the day's target.
update company_settings
set overtime_rule = 'AFTER_WEEKLY_TARGET',
    updated_at    = now(),
    version       = version + 1
where id = 1
  and overtime_rule <> 'AFTER_WEEKLY_TARGET';
