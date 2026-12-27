-- Nia phase 3 (employer workspace). Run once in Supabase > SQL Editor, after database-05-admin-control.sql and before uploading the files.
-- (database-02-traction.sql, already in your project, is a different, older file.) Safe to run again.

-- Private notes and ratings. Only the employer who wrote them can see them.
create table if not exists public.applicant_notes (
  application_id text not null,
  employer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rating smallint check (rating between 1 and 5),
  note text check (char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (application_id, employer_id)
);
alter table public.applicant_notes enable row level security;
grant select, insert, update, delete on public.applicant_notes to authenticated;
drop policy if exists "own notes" on public.applicant_notes;
create policy "own notes" on public.applicant_notes for all to authenticated
  using (employer_id = auth.uid())
  with check (employer_id = auth.uid() and exists (
    select 1 from public.applications a join public.opportunities o on o.id = a.opportunity_id
    where a.id::text = applicant_notes.application_id and o.employer_id = auth.uid()));

-- Listing drafts. Kept apart from live listings, so students and reviewers never see them.
create table if not exists public.listing_drafts (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 40000),
  updated_at timestamptz not null default now()
);
alter table public.listing_drafts enable row level security;
grant select, insert, update, delete on public.listing_drafts to authenticated;
drop policy if exists "own drafts" on public.listing_drafts;
create policy "own drafts" on public.listing_drafts for all to authenticated
  using (employer_id = auth.uid()) with check (employer_id = auth.uid());

-- Message templates.
create table if not exists public.message_templates (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  title text not null check (char_length(title) between 1 and 120),
  body text check (char_length(body) <= 500),
  created_at timestamptz not null default now()
);
alter table public.message_templates enable row level security;
grant select, insert, update, delete on public.message_templates to authenticated;
drop policy if exists "own templates" on public.message_templates;
create policy "own templates" on public.message_templates for all to authenticated
  using (employer_id = auth.uid()) with check (employer_id = auth.uid());

-- Listing views: one per signed-in student per listing per day.
create table if not exists public.listing_views (
  opportunity_id text not null,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (opportunity_id, viewer_id, day)
);
alter table public.listing_views enable row level security; -- no policies: only the functions below use it

create or replace function public.log_listing_view(p_id text) returns void
language sql security definer set search_path = public as $$
  insert into listing_views
  select p_id, auth.uid(), (now() at time zone 'Africa/Nairobi')::date
  where exists (select 1 from opportunities o where o.id::text = p_id and o.status::text = 'published')
    and exists (select 1 from profiles p where p.id = auth.uid() and p.role::text = 'student')
  on conflict do nothing
$$;
revoke execute on function public.log_listing_view(text) from public, anon;
grant execute on function public.log_listing_view(text) to authenticated;

create or replace function public.employer_listing_stats()
returns table(opportunity_id text, views bigint, saves bigint)
language sql stable security definer set search_path = public as $$
  select o.id::text,
    (select count(*) from listing_views v where v.opportunity_id = o.id::text),
    (select count(*) from saved_listings s where s.opportunity_id = o.id)
  from opportunities o where o.employer_id = auth.uid()
$$;
revoke execute on function public.employer_listing_stats() from public, anon;
grant execute on function public.employer_listing_stats() to authenticated;

-- A message to chosen applicants of one of your own listings (not to everyone).
create or replace function public.send_selected_message(p_opp text, p_users uuid[], p_title text, p_body text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  o record; m record; who uuid[]; n integer; org text;
begin
  select e.org_name into org from employer_profiles e join profiles p on p.id = e.user_id
    where e.user_id = auth.uid() and e.status::text = 'approved' and p.role::text = 'employer' and p.status::text is distinct from 'banned';
  if org is null then raise exception 'Only approved employers can send messages'; end if;
  select * into o from opportunities where id::text = p_opp and employer_id = auth.uid();
  if not found then raise exception 'Not your listing'; end if;
  if coalesce(trim(p_title), '') = '' or char_length(p_title) > 120 or char_length(coalesce(p_body, '')) > 500 then
    raise exception 'Add a title (up to 120 characters) and keep the message under 500';
  end if;
  if (select count(*) from opportunity_messages where sender_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Daily message limit reached. Try again tomorrow.';
  end if;
  select array_agg(distinct a.user_id) into who from applications a
    where a.opportunity_id = o.id and a.user_id = any(p_users) and a.status::text <> 'withdrawn';
  n := coalesce(array_length(who, 1), 0);
  if n = 0 then raise exception 'None of the chosen people applied to this listing'; end if;
  insert into opportunity_messages (opportunity_id, sender_id, sender_role, sender_name, opp_title, opp_company, title, body, recipient_count)
    values (o.id, auth.uid(), 'employer', org, o.title, o.company, trim(p_title), nullif(trim(coalesce(p_body, '')), ''), n)
    returning * into m;
  insert into message_recipients (message_id, user_id, created_at) select m.id, u, now() from unnest(who) u;
  return n;
end $$;
revoke execute on function public.send_selected_message(text, uuid[], text, text) from public, anon;
grant execute on function public.send_selected_message(text, uuid[], text, text) to authenticated;
