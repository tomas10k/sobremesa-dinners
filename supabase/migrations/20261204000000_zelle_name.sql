-- Whose Zelle it is, shown next to the number so students know the right name
-- comes up in their bank. Admin-only like the rest of the payment details.
alter table public.events
  add column zelle_name text check (char_length(zelle_name) <= 120);
