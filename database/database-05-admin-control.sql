-- Nia phase 2 (admin control). Run once in Supabase > SQL Editor, BEFORE uploading the new files.
-- Safe to run again.

-- 1. Listings can be archived instead of deleted.
alter table public.opportunities add column if not exists archived_at timestamptz;

-- 2. Reasons for declined listings. Staff write them; the employer who owns the listing can read them.
create table if not exists public.listing_reviews (
  id bigint generated always as identity primary key,
  opportunity_id text not null,
  reason text not null check (char_length(reason) between 1 and 500),
  reviewer uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.listing_reviews enable row level security;
grant select, insert, delete on public.listing_reviews to authenticated;

drop policy if exists "staff manage reviews" on public.listing_reviews;
create policy "staff manage reviews" on public.listing_reviews for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text in ('admin','moderator') and p.status::text is distinct from 'banned'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text in ('admin','moderator') and p.status::text is distinct from 'banned'));

drop policy if exists "employer reads own reviews" on public.listing_reviews;
create policy "employer reads own reviews" on public.listing_reviews for select to authenticated
  using (exists (select 1 from public.opportunities o where o.id::text = listing_reviews.opportunity_id and o.employer_id = auth.uid()));

-- 3. Two-step sign-in. Accounts that have NOT turned it on are not affected.
-- Once an account turns it on, its data is only readable after the 6-digit code is entered.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified')
$$;
grant execute on function public.mfa_ok() to authenticated;

drop policy if exists "two step" on public.profiles;
create policy "two step" on public.profiles as restrictive for all to authenticated
  using (id = auth.uid() or public.mfa_ok()) with check (public.mfa_ok());

do $$
declare t text;
begin
  foreach t in array array['applications','opportunities','employer_profiles','payments','subscriptions','audit_log','listing_reports','app_settings','plans'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "two step" on public.%I', t);
      execute format('create policy "two step" on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
    end if;
  end loop;
end $$;

-- CVs
drop policy if exists "two step resumes" on storage.objects;
create policy "two step resumes" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'resumes' or public.mfa_ok()) with check (bucket_id <> 'resumes' or public.mfa_ok());

-- LOST PHONE? Remove that person's authenticator here, then they can sign in with the password alone:
--   delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'you@example.com');
