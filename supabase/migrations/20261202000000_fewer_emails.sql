-- Fewer emails per dinner: three for speakers, three for students.
-- Speakers now get a calendar placeholder sent by hand ('speaker_hold'), then one
-- email the day before with the address ('speaker_day'), then the thank-you.
-- The old kinds stay allowed so past dinners keep their history.
alter table public.email_log drop constraint email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in (
  'speaker_hold', 'speaker_day', 'speaker_after',
  'student_week', 'student_day', 'student_after',
  'speaker_confirmed', 'speaker_week'
));

-- The thank-yous can carry a short recap of the night, written per audience and
-- language, and the photos can be left out.
alter table public.email_drafts
  add column recap text not null default '' check (char_length(recap) <= 3000),
  add column photos boolean not null default true;
