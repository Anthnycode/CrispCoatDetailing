-- Crisp Coat: customer texts (booked, started, finished, receipt).
-- Run once in Supabase > SQL editor, after 2026-12-08_customers_vehicles_ops.sql. Safe to run again.

-- A job can now be "in progress" between confirmed and done
alter table bookings drop constraint if exists bookings_status_check;
alter table bookings add constraint bookings_status_check
  check (status in ('new','confirmed','in_progress','done','cancelled','no_show'));

-- How the customer paid (shown on the receipt text)
alter table bookings add column if not exists paid_with text;

-- Every text sent for this booking: [{ kind: booked|started|finished|receipt, at, ok, error? }]
alter table bookings add column if not exists texts jsonb not null default '[]'::jsonb;
