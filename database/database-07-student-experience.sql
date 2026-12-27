-- Nia phase 4 (student experience and private staff notes). Run once in Supabase > SQL Editor,
-- after database-05-admin-control.sql and before uploading the files. Safe to run again.

-- 1. Team notes move out of reach of employers and students.
-- Before this they sat on the application and report rows, which other people can read.
create table if not exists public.staff_notes (
  kind text not null check (kind in ('application','report')),
  ref_id text not null,
  note text not null,
  author uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
alter table public.staff_notes enable row level security;
grant select, insert, update, delete on public.staff_notes to authenticated;
revoke all on public.staff_notes from anon;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.role::text in ('admin','moderator') and p.status::text is distinct from 'banned')
$$;
grant execute on function public.is_staff() to authenticated;

drop policy if exists "staff only" on public.staff_notes;
create policy "staff only" on public.staff_notes for all to authenticated
  using (public.is_staff() and public.mfa_ok()) with check (public.is_staff() and public.mfa_ok());

-- Anything still written to the old columns (an old copy of the admin page, say) is moved across.
create or replace function public.move_staff_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.admin_notes is not null then
    -- auth.uid() is null in the SQL editor, where this script itself runs.
    if tg_op = 'UPDATE' and trim(new.admin_notes) <> '' and (auth.uid() is null or public.is_staff()) then
      insert into staff_notes (kind, ref_id, note) values (tg_argv[0], new.id::text, new.admin_notes)
      on conflict (kind, ref_id) do update set note = excluded.note, author = auth.uid(), updated_at = now();
    end if;
    new.admin_notes := null;
  end if;
  return new;
end $$;

create or replace function public.drop_staff_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from staff_notes where kind = tg_argv[0] and ref_id = old.id::text;
  return old;
end $$;

do $$
declare t text; k text;
begin
  for t, k in values ('applications','application'), ('listing_reports','report') loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'admin_notes') then
      execute format('drop trigger if exists move_staff_note on public.%I', t);
      execute format('create trigger move_staff_note before insert or update on public.%I for each row execute function public.move_staff_note(%L)', t, k);
      execute format('drop trigger if exists drop_staff_note on public.%I', t);
      execute format('create trigger drop_staff_note after delete on public.%I for each row execute function public.drop_staff_note(%L)', t, k);
      -- Moves the notes you already have; the trigger does the copying and empties the column.
      execute format('update public.%I set admin_notes = admin_notes where admin_notes is not null', t);
    end if;
  end loop;
end $$;

-- 2. Pay, duration and work mode on listings.
alter table public.opportunities add column if not exists pay text check (char_length(pay) <= 80);
alter table public.opportunities add column if not exists duration text check (char_length(duration) <= 60);
alter table public.opportunities add column if not exists work_mode text check (work_mode in ('On site','Hybrid','Remote'));

-- 3. What students may see about the organisation behind a live listing. Nothing about its contact person.
create or replace function public.public_employer(p_opp text)
returns table(org_name text, about text, location text, website text, logo_url text, since timestamptz, live_listings bigint)
language sql stable security definer set search_path = public as $$
  select e.org_name::text, e.about::text, e.location::text, e.website::text, e.logo_url::text, (to_jsonb(e)->>'created_at')::timestamptz,
    (select count(*) from opportunities x where x.employer_id = e.user_id and x.status::text = 'published')
  from opportunities o join employer_profiles e on e.user_id = o.employer_id
  where o.id::text = p_opp and o.status::text = 'published' and e.status::text = 'approved'
$$;
revoke execute on function public.public_employer(text) from public, anon;
grant execute on function public.public_employer(text) to authenticated;
