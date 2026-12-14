-- The students' decisions go out together: "you're in" (student_week), the waitlist
-- and "not this time". The last two are new email kinds.
alter table public.email_log drop constraint email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in (
  'speaker_hold', 'speaker_day', 'speaker_after',
  'student_week', 'student_waitlist', 'student_no', 'student_day', 'student_after',
  'speaker_confirmed', 'speaker_week'
));
