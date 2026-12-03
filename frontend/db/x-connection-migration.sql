-- Apply this migration before enabling Privy-linked X account badges.

alter table users add column if not exists x_user_id text unique;
alter table users add column if not exists x_handle text;
alter table users add column if not exists x_display_name text;
alter table users add column if not exists x_image_url text;
alter table users add column if not exists x_connected_at timestamptz;
