-- Nia pilot mode. Run once in Supabase > SQL Editor, after database-09. Safe to run again.

create or replace function public.pilot_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value::text = 'true' from public.app_settings where key = 'pilot_mode'), false)
$$;
grant execute on function public.pilot_on() to anon, authenticated;

-- Admin switch. Turns the paywall off, and restores its earlier setting when the pilot ends.
create or replace function public.set_pilot_mode(p_on boolean) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.mfa_ok() or not exists (select 1 from public.profiles
      where id = auth.uid() and role::text = 'admin' and status::text is distinct from 'banned') then
    raise exception 'Only an admin can change pilot mode.';
  end if;
  if p_on = public.pilot_on() then return; end if;

  if p_on then
    insert into public.app_settings (key, value, updated_at)
      select 'pilot_saved_paywall', value, now() from public.app_settings where key = 'subscriptions_required'
      on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;

  insert into public.app_settings (key, value, updated_at) values ('pilot_mode', to_jsonb(p_on), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();

  insert into public.app_settings (key, value, updated_at)
    values ('subscriptions_required',
      case when p_on then to_jsonb(false)
           else coalesce((select to_jsonb(value::text = 'true') from public.app_settings where key = 'pilot_saved_paywall'), to_jsonb(false)) end, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
revoke all on function public.set_pilot_mode(boolean) from public, anon;
grant execute on function public.set_pilot_mode(boolean) to authenticated;

-- The paywall cannot be turned back on during the pilot.
create or replace function public.pilot_guard_paywall() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.key = 'subscriptions_required' and new.value::text = 'true' and public.pilot_on() then
    raise exception 'Pilot mode is on. End the pilot before turning on the paywall.';
  end if;
  return new;
end $$;
drop trigger if exists pilot_guard_paywall on public.app_settings;
create trigger pilot_guard_paywall before insert or update on public.app_settings
  for each row execute function public.pilot_guard_paywall();

-- No new applications, commissions or program sign-ups during the pilot. Existing rows are kept.
create or replace function public.pilot_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.pilot_on() then raise exception 'This feature is paused during the Nia pilot.'; end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['applications','program_signups'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists pilot_block on public.%I', t);
      execute format('create trigger pilot_block before insert on public.%I for each row execute function public.pilot_block()', t);
    end if;
  end loop;
end $$;

-- Commissions are skipped quietly, so that nothing else in the same transaction fails.
create or replace function public.pilot_skip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.pilot_on() then return null; end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.commissions') is not null then
    drop trigger if exists pilot_skip on public.commissions;
    create trigger pilot_skip before insert on public.commissions for each row execute function public.pilot_skip();
  end if;
end $$;

-- Profiles: no new phone, WhatsApp, bio, photo or CV. People can still remove what they have.
create or replace function public.pilot_trim_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := '{}'; n jsonb := to_jsonb(new); k text;
begin
  if not public.pilot_on() then return new; end if;
  if tg_op = 'UPDATE' then o := to_jsonb(old);
  else
    -- A profile save is an upsert: this trigger runs first as an insert, so look up the stored row.
    -- Without this, saving a profile would erase the phone, bio, photo and CV already there.
    select to_jsonb(p) into o from public.profiles p where p.id = new.id;
    o := coalesce(o, '{}');
  end if;
  foreach k in array array['phone','whatsapp','bio','avatar_url','resume_url'] loop
    if coalesce(n->>k, '') <> '' and (n->>k) is distinct from (o->>k) then
      new := jsonb_populate_record(new, jsonb_build_object(k, o->k));
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists pilot_trim_profile on public.profiles;
create trigger pilot_trim_profile before insert or update on public.profiles
  for each row execute function public.pilot_trim_profile();

-- No CV or photo uploads.
drop policy if exists "pilot no uploads" on storage.objects;
create policy "pilot no uploads" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('resumes','avatars') or not public.pilot_on());
