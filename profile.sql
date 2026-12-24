-- Run once in Supabase > SQL Editor, before uploading the new files.
alter table public.employer_profiles add column if not exists location text, add column if not exists logo_url text;

create or replace function public.update_employer_profile(p json) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p->>'website', '') <> '' and p->>'website' !~* '^https?://' then
    raise exception 'Website must start with http:// or https://';
  end if;
  if p->>'logo_url' is not null and position('/listing-logos/' || auth.uid()::text || '/brand-' in p->>'logo_url') = 0 then
    raise exception 'Invalid logo';
  end if;
  update employer_profiles set location = left(p->>'location', 100), contact_name = left(p->>'contact_name', 100),
    phone = left(p->>'phone', 30), website = left(p->>'website', 200), about = left(p->>'about', 800), logo_url = p->>'logo_url'
  where user_id = auth.uid() and status::text = 'approved';
  if not found then raise exception 'Only approved employers can edit their profile'; end if;
end $$;
grant execute on function public.update_employer_profile(json) to authenticated;
