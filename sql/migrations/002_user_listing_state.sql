-- Per-user state of a listing: favorite / discarded (mutually exclusive) and a free-text note.
create table if not exists public.user_listing_state (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id text not null references public.property_data (id) on delete cascade,
  status      text,  -- 'favorite' | 'discarded' | NULL (row kept only for its note)
  note        text,
  created_at  timestamp without time zone not null default (now() at time zone 'America/Santiago'),
  updated_at  timestamp without time zone not null default (now() at time zone 'America/Santiago'),
  primary key (user_id, property_id),
  constraint user_listing_state_status_check check (status in ('favorite', 'discarded')),
  constraint user_listing_state_note_check check (note is null or char_length(note) <= 4000)
);

alter table public.user_listing_state enable row level security;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := (now() at time zone 'America/Santiago');
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists user_listing_state_set_updated_at on public.user_listing_state;
create trigger user_listing_state_set_updated_at
before update on public.user_listing_state
for each row execute function public.set_updated_at();

-- Rollback (loses favorites and notes; run export_user_state.py first):
--   drop table if exists public.user_listing_state;
--   drop function if exists public.set_updated_at();
