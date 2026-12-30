-- Per-warning acknowledgement. Acknowledging hides only that warning banner.
-- The warning row, strike count, active status and enforcement stay unchanged.
alter table "user_warnings" add column if not exists "acknowledged_at" timestamp with time zone;
