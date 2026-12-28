-- Nia phase 6: the sign-up to placement funnel. Run once in Supabase > SQL Editor,
-- after database-05-admin-control.sql and database-02-traction.sql. Safe to run again.

-- Remember when an application first reached the shortlist, so a later "rejected" does not erase it.
alter table public.applications add column if not exists shortlisted_at timestamptz;

create or replace function public.guard_shortlisted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.shortlisted_at := case when tg_op = 'UPDATE' then old.shortlisted_at end;
  if tg_op = 'UPDATE' and new.shortlisted_at is null and new.status::text in ('shortlisted','contacted') then
    new.shortlisted_at := now();
  end if;
  return new;
end $$;

drop trigger if exists guard_shortlisted on public.applications;
-- Applications already at that stage (the date is when this file is run).
update public.applications set shortlisted_at = now() where shortlisted_at is null and status::text in ('shortlisted','contacted');
create trigger guard_shortlisted before insert or update on public.applications
  for each row execute function public.guard_shortlisted();

-- Students only. Each step counts people who also passed every step before it.
create or replace function public.funnel_stats(p_days int default null) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = auth.uid() and role::text in ('admin','moderator') and status::text <> 'banned')
     or not public.mfa_ok() then
    raise exception 'Not allowed';
  end if;
  return (
    with s as (
      select p.id,
        coalesce(p.full_name,'') <> '' and coalesce(p.institution,'') <> '' and coalesce(p.course,'') <> '' and coalesce(p.resume_url,'') <> '' as complete,
        exists (select 1 from applications a where a.user_id = p.id and a.status::text <> 'withdrawn') as applied,
        exists (select 1 from applications a where a.user_id = p.id and (a.shortlisted_at is not null or a.placed_at is not null)) as shortlisted,
        exists (select 1 from applications a where a.user_id = p.id and a.placed_at is not null) as placed
      from profiles p
      where coalesce(p.role::text,'student') = 'student'
        and (p_days is null or p.created_at >= now() - make_interval(days => p_days))
    )
    select json_build_object(
      'signed_up', count(*),
      'completed', count(*) filter (where complete),
      'applied', count(*) filter (where complete and applied),
      'shortlisted', count(*) filter (where complete and applied and shortlisted),
      'placed', count(*) filter (where complete and applied and shortlisted and placed),
      'applied_incomplete', count(*) filter (where applied and not complete))
    from s);
end $$;
revoke execute on function public.funnel_stats(int) from public, anon;
grant execute on function public.funnel_stats(int) to authenticated;
