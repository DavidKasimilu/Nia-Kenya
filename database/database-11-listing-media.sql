-- Listing images (up to 2) or a PDF. Run once in Supabase > SQL Editor, after database-10. Safe to run again.
alter table public.opportunities add column if not exists media jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-media', 'listing-media', true, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Admins, moderators and approved employers may upload, into their own folder only.
drop policy if exists "listing media upload" on storage.objects;
create policy "listing media upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'listing-media' and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status::text is distinct from 'banned'
    and (p.role::text in ('admin','moderator')
      or (p.role::text = 'employer' and exists (select 1 from public.employer_profiles e where e.user_id = p.id and e.status::text = 'approved')))));

-- Keeps the column to our own files, and sends an employer's changed pictures back for review.
create or replace function public.guard_media() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb; u text;
begin
  if tg_op = 'UPDATE' and new.media is not distinct from old.media then return new; end if;
  if new.media is not null and jsonb_typeof(new.media) <> 'null' then
    if jsonb_typeof(new.media) <> 'array' or jsonb_array_length(new.media) > 2 then raise exception 'A listing takes up to 2 images, or 1 PDF.'; end if;
    for m in select * from jsonb_array_elements(new.media) loop
      if m ? 'pdf' and jsonb_array_length(new.media) > 1 then raise exception 'A listing takes up to 2 images, or 1 PDF.'; end if;
      foreach u in array array[m->>'url', m->>'pdf'] loop
        if u is not null and u !~ '^https://[^"''<> ]+/storage/v1/object/public/listing-media/[^"''<> ]+$' then raise exception 'Upload the file through Nia.'; end if;
      end loop;
      if m->>'url' is null then raise exception 'Every image needs an address.'; end if;
    end loop;
  end if;
  if tg_op = 'UPDATE' and old.status::text = 'published' and auth.uid() is not null
     and not exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin','moderator')) then
    new := jsonb_populate_record(new, '{"status":"pending"}');
  end if;
  return new;
end $$;
drop trigger if exists zz_guard_media on public.opportunities;
create trigger zz_guard_media before insert or update on public.opportunities
  for each row execute function public.guard_media();

-- Old files can be removed by whoever uploaded them, or by an admin or moderator.
drop policy if exists "listing media read own" on storage.objects;
create policy "listing media read own" on storage.objects for select to authenticated using (
  bucket_id = 'listing-media' and ((storage.foldername(name))[1] = auth.uid()::text
  or exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin','moderator') and status::text is distinct from 'banned')));
drop policy if exists "listing media delete" on storage.objects;
create policy "listing media delete" on storage.objects for delete to authenticated using (
  bucket_id = 'listing-media' and ((storage.foldername(name))[1] = auth.uid()::text
  or exists (select 1 from public.profiles where id = auth.uid() and role::text in ('admin','moderator') and status::text is distinct from 'banned')));

-- The public listing page shows the pictures too (same function as database-08, plus media).
create or replace function public.public_listing(p_id text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('title', o.title, 'company', o.company, 'location', o.location, 'type', o.type,
    'description', o.description, 'deadline', o.deadline, 'source_url', o.source_url, 'verified_at', o.verified_at,
    'work_mode', to_jsonb(o)->>'work_mode', 'pay', to_jsonb(o)->>'pay', 'duration', to_jsonb(o)->>'duration', 'logo_url', to_jsonb(o)->>'logo_url',
    'media', o.media)
  from opportunities o
  where o.id::text = p_id and o.status::text = 'published' and (o.deadline is null or o.deadline > now())
$$;
grant execute on function public.public_listing(text) to anon, authenticated;
