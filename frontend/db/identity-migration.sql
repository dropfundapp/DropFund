-- Apply this migration to the existing Neon database before deploying the identity changes.
create table if not exists users (
  privy_did text primary key,
  solana_address text not null unique,
  display_name text not null check (char_length(display_name) <= 50),
  image_url text,
  name_change_count integer not null default 0 check (name_change_count between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table campaigns add column if not exists creator_display_name text;

update campaigns
set creator_display_name = 'DropFund creator'
where creator_display_name is null;

alter table campaigns alter column creator_display_name set not null;

alter table users drop constraint if exists users_display_name_check;
alter table users add constraint users_display_name_check check (char_length(display_name) <= 50);