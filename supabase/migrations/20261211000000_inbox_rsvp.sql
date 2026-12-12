-- hola@sobremesadinners.com receives mail through Resend: every email is kept here
-- (and forwarded to both founders). Calendar replies to our invitations update who
-- accepted or declined; delivery and clicks come from Resend's webhooks too.

-- ---------------------------------------------------------------- inbox
create table public.inbox (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  resend_id text not null unique,
  from_email text not null,
  from_name text,
  to_emails text[] not null default '{}',
  subject text not null default '',
  text_body text,
  html_body text,
  -- A calendar reply: 'accepted' | 'declined' | 'tentative', and whose invitation.
  rsvp text check (rsvp in ('accepted', 'declined', 'tentative')),
  event_id uuid references public.events (id) on delete set null,
  forwarded boolean not null default false
);
alter table public.inbox enable row level security;
create policy "admins manage inbox" on public.inbox for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- calendar answers
alter table public.event_speakers
  add column invite_response text check (invite_response in ('accepted', 'declined', 'tentative')),
  add column invite_response_at timestamptz;

alter table public.students
  add column invite_response text check (invite_response in ('accepted', 'declined', 'tentative')),
  add column invite_response_at timestamptz,
  add column cancelled_at timestamptz;

-- A student who had a seat and gave it up.
alter table public.students drop constraint students_status_check;
alter table public.students add constraint students_status_check
  check (status in ('applied', 'accepted', 'waitlist', 'rejected', 'confirmed', 'attended', 'cancelled'));

-- ---------------------------------------------------------------- delivery
alter table public.email_log
  add column delivered_at timestamptz,
  add column clicked_at timestamptz,
  add column bounced_at timestamptz;
create index email_log_provider_id on public.email_log (provider_id);
