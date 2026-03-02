create table if not exists public.unknown_locations (
  normalized_name text primary key,
  display_name text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  seen_count integer not null default 1 check (seen_count > 0)
);

create table if not exists public.resolved_locations (
  normalized_name text primary key,
  display_name text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_resolved_locations_touch_updated_at on public.resolved_locations;
create trigger trg_resolved_locations_touch_updated_at
before update on public.resolved_locations
for each row
execute function public.touch_updated_at();

create or replace function public.upsert_unknown_locations(entries jsonb)
returns void
language plpgsql
security definer
as $$
declare
  entry jsonb;
  normalized text;
  display text;
begin
  if entries is null then
    return;
  end if;

  for entry in select * from jsonb_array_elements(entries)
  loop
    normalized := trim(entry->>'normalized_name');
    display := trim(entry->>'display_name');

    if normalized is null or normalized = '' or display is null or display = '' then
      continue;
    end if;

    insert into public.unknown_locations (normalized_name, display_name, first_seen_at, last_seen_at, seen_count)
    values (normalized, display, now(), now(), 1)
    on conflict (normalized_name) do update
    set
      display_name = excluded.display_name,
      last_seen_at = now(),
      seen_count = public.unknown_locations.seen_count + 1;
  end loop;
end;
$$;

revoke all on table public.unknown_locations from anon, authenticated;
revoke all on table public.resolved_locations from anon, authenticated;
revoke all on function public.upsert_unknown_locations(jsonb) from anon, authenticated;

