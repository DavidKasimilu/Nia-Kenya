-- Read-only checks. Run in Supabase > SQL Editor. Nothing here changes data.

-- 1. CVs must be private: "resumes" should show public = false.
select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

-- 2. Who can touch stored files. No rule on "resumes" should be open to anon or to every signed-in user.
select policyname, cmd, roles, qual, with_check from pg_policies
where schemaname = 'storage' and tablename = 'objects' order by policyname;

-- 3. Who is an admin or moderator. Your own admin account must be listed as admin.
select email, role, status from public.profiles where role::text in ('admin','moderator') order by role, email;

-- If check 1 shows resumes as public, make it private with:
-- update storage.buckets set public = false where id = 'resumes';
