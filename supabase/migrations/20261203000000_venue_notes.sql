-- Optional notes on how to get in (buzzer, floor, parking), shown under the address
-- in the day-before emails. Private like the venue: anon has no grant on it.
alter table public.events
  add column venue_notes text check (char_length(venue_notes) <= 300);
