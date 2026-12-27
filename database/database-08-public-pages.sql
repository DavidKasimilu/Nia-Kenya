-- Nia phase 5: what visitors without an account can read. Run once in Supabase > SQL Editor,
-- after database-07-student-experience.sql. Safe to run again.

-- 1. Search live listings from the home page (no contact details, no descriptions).
create or replace function public.public_search_listings(p_q text default '', p_location text default '', p_type text default '', p_limit int default 5)
returns table(id text, title text, company text, location text, type text, logo_url text, created_at timestamptz, deadline timestamptz, verified boolean, total bigint)
language sql stable security definer set search_path = public as $$
  select o.id::text, o.title::text, o.company::text, o.location::text, o.type::text, to_jsonb(o)->>'logo_url',
         o.created_at::timestamptz, o.deadline::timestamptz, o.verified_at is not null, count(*) over ()
  from opportunities o
  where o.status::text = 'published' and (o.deadline is null or o.deadline > now())
    and (coalesce(p_type,'') = '' or lower(o.type::text) = lower(p_type))
    and (coalesce(p_q,'') = '' or position(lower(left(p_q,60)) in lower(o.title || ' ' || o.company)) > 0)
    and (coalesce(p_location,'') = '' or position(lower(left(p_location,60)) in lower(coalesce(o.location,''))) > 0)
  order by coalesce((to_jsonb(o)->>'featured')::boolean, false) desc, o.created_at desc
  limit least(greatest(coalesce(p_limit,5),1),10)
$$;
grant execute on function public.public_search_listings(text,text,text,int) to anon, authenticated;

-- 2. The listing page also shows work mode, pay, duration and logo.
create or replace function public.public_listing(p_id text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('title', o.title, 'company', o.company, 'location', o.location, 'type', o.type,
    'description', o.description, 'deadline', o.deadline, 'source_url', o.source_url, 'verified_at', o.verified_at,
    'work_mode', to_jsonb(o)->>'work_mode', 'pay', to_jsonb(o)->>'pay', 'duration', to_jsonb(o)->>'duration', 'logo_url', to_jsonb(o)->>'logo_url')
  from opportunities o
  where o.id::text = p_id and o.status::text = 'published' and (o.deadline is null or o.deadline > now())
$$;
grant execute on function public.public_listing(text) to anon, authenticated;

-- 3. Real numbers for the home page. A number is only sent once it is big enough to show.
create or replace function public.public_site_stats() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'listings', (select case when count(*) >= 10 then count(*) end from opportunities where status::text = 'published' and (deadline is null or deadline > now())),
    'employers', (select case when count(*) >= 3 then count(*) end from employer_profiles where status::text = 'approved'),
    'students', (select case when count(*) >= 50 then count(*) end from profiles where role::text = 'student'))
$$;
grant execute on function public.public_site_stats() to anon, authenticated;

-- 4. Current membership prices, so the home page never goes out of date.
create or replace function public.public_plans() returns table(name text, amount_kes numeric)
language sql stable security definer set search_path = public as $$
  select p.name::text, p.amount_kes::numeric from plans p where p.active order by p.amount_kes
$$;
grant execute on function public.public_plans() to anon, authenticated;
