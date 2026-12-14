-- Up to three guiding questions per dinner. Students vote for the one they most want
-- to talk about when they apply, and can add their own question for the speakers.
alter table public.events
  add column guiding_questions text[] not null default '{}'
    check (cardinality(guiding_questions) <= 3);
grant select (guiding_questions) on public.events to anon;

alter table public.students
  add column question_vote smallint check (question_vote between 0 and 2),
  add column question text check (char_length(question) <= 500);

-- How students may reach each speaker after the dinner (in the thank-you), only with
-- the speaker's OK. WhatsApp needs their number.
alter table public.speakers
  add column phone text check (char_length(phone) <= 30),
  add column contact_whatsapp boolean not null default false,
  add column contact_email boolean not null default false,
  add column contact_linkedin boolean not null default false;
