-- Nia phase 1. Run once in Supabase > SQL Editor, before uploading the new files.
alter table public.opportunities
  add column if not exists source_url text,
  add column if not exists verified_at timestamptz;

-- Only staff can verify. An employer editing a listing removes its badge.
create or replace function public.guard_verification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or exists (select 1 from profiles where id = auth.uid() and role::text in ('admin','moderator')) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.source_url := null; new.verified_at := null;
  elsif (new.title, new.company, new.location, new.type, new.description, new.deadline)
        is distinct from (old.title, old.company, old.location, old.type, old.description, old.deadline) then
    new.source_url := old.source_url; new.verified_at := null;
  else
    new.source_url := old.source_url; new.verified_at := old.verified_at;
  end if;
  return new;
end $$;
drop trigger if exists guard_verification on public.opportunities;
create trigger guard_verification before insert or update on public.opportunities
  for each row execute function public.guard_verification();

-- Lets visitors without an account read one live listing.
create or replace function public.public_listing(p_id text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('title', title, 'company', company, 'location', location, 'type', type,
    'description', description, 'deadline', deadline, 'source_url', source_url, 'verified_at', verified_at)
  from opportunities
  where id::text = p_id and status::text = 'published' and (deadline is null or deadline > now())
$$;
grant execute on function public.public_listing(text) to anon, authenticated;
