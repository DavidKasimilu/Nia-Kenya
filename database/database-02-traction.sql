-- Nia phase 3. Run once in Supabase > SQL Editor, before uploading the new files.
create table if not exists public.activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
alter table public.activity_days enable row level security; -- no policies: only the functions below use it

create or replace function public.touch_activity() returns void
language sql security definer set search_path = public as $$
  insert into activity_days select auth.uid(), (now() at time zone 'Africa/Nairobi')::date
  where auth.uid() is not null on conflict do nothing
$$;
grant execute on function public.touch_activity() to authenticated;

alter table public.applications
  add column if not exists first_response_at timestamptz,
  add column if not exists placed_at timestamptz;

create or replace function public.guard_traction() returns trigger
language plpgsql security definer set search_path = public as $$
declare staff boolean := exists (select 1 from profiles where id = auth.uid() and role::text in ('admin','moderator'));
begin
  if tg_op = 'INSERT' then
    new.first_response_at := null; new.placed_at := null;
    return new;
  end if;
  new.first_response_at := old.first_response_at;
  if new.first_response_at is null and new.status is distinct from old.status
     and new.status::text in ('reviewing','shortlisted','contacted','rejected') then
    new.first_response_at := now();
  end if;
  if auth.uid() is not null and not staff then new.placed_at := old.placed_at; end if;
  return new;
end $$;
drop trigger if exists guard_traction on public.applications;
create trigger guard_traction before insert or update on public.applications
  for each row execute function public.guard_traction();

create or replace function public.traction_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role::text in ('admin','moderator')) then
    raise exception 'Not allowed';
  end if;
  return json_build_object(
    'active_7d', (select count(distinct a.user_id) from activity_days a join profiles p on p.id = a.user_id where p.role::text = 'student' and a.day > today - 7),
    'active_30d', (select count(distinct a.user_id) from activity_days a join profiles p on p.id = a.user_id where p.role::text = 'student' and a.day > today - 30),
    'per_listing', (select round(avg(n), 1) from (select count(x.id) n from opportunities o left join applications x on x.opportunity_id = o.id and x.status::text <> 'withdrawn' where o.status::text in ('published','closed') group by o.id) q),
    'response_hours', (select round((percentile_cont(0.5) within group (order by extract(epoch from first_response_at - created_at)) / 3600)::numeric, 1) from applications where first_response_at is not null),
    'responded', (select count(*) from applications where first_response_at is not null),
    'placements', (select count(*) from applications where placed_at is not null));
end $$;
grant execute on function public.traction_stats() to authenticated;
